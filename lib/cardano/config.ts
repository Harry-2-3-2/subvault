import {
  applyParamsToScript,
  deserializeAddress,
  resolveScriptHash,
  serializePlutusScript,
  serializeRewardAddress,
  mOutputReference,
  mPubKeyAddress,
  type PlutusScript,
} from "@meshsdk/core";
import { KoiosProvider } from "@meshsdk/provider";

const NETWORK = "preprod" as const;
const NETWORK_ID = 0;
const REGISTRY_TOKEN_NAME = "5355425641554c542d494e444558";

export const CIP68_100_PREFIX = "000643b0";
export const CIP68_222_PREFIX = "000de140";
export const BASE_CYCLE_FEE = BigInt(10_000_000);
export const MINIMUM_VAULT_LOVELACE = BigInt(2_000_000);

export type Deployment = {
  providerAddress: string;
  registrySeed: { txHash: string; outputIndex: number };
  registryPolicy: PlutusScript;
  registryPolicyId: string;
  subscription: PlutusScript;
  subscriptionHash: string;
  scriptAddress: string;
  rewardAddress: string;
  registryUnit: string;
};

type BlueprintValidator = {
  title: string;
  compiledCode: string;
};

type Blueprint = {
  validators: BlueprintValidator[];
};

let provider: KoiosProvider | undefined;
let deployment: Deployment | undefined;

export function getProvider(): KoiosProvider {
  if (!provider) provider = new KoiosProvider(NETWORK, "");
  return provider;
}

export function getProviderPaymentKeyHash(): string {
  const hash = deserializeAddress(requiredEnv("NEXT_PUBLIC_PROVIDER_ADDRESS")).pubKeyHash;
  if (!hash) throw new Error("The configured provider address must have a public-key payment credential.");
  return hash;
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env.local and configure it.`);
  return value;
}

function getSeedReference(): { txHash: string; outputIndex: number } {
  const txHash = requiredEnv("NEXT_PUBLIC_REGISTRY_SEED_TX_HASH");
  const outputIndexText = requiredEnv("NEXT_PUBLIC_REGISTRY_SEED_OUTPUT_INDEX");
  const outputIndex = Number(outputIndexText);
  if (!/^[0-9a-f]{64}$/i.test(txHash)) {
    throw new Error("NEXT_PUBLIC_REGISTRY_SEED_TX_HASH must be a 64-character transaction hash.");
  }
  if (!Number.isSafeInteger(outputIndex) || outputIndex < 0) {
    throw new Error("NEXT_PUBLIC_REGISTRY_SEED_OUTPUT_INDEX must be a non-negative integer.");
  }
  return { txHash, outputIndex };
}

async function loadBlueprint(): Promise<Blueprint> {
  const response = await fetch("/contracts/plutus.json");
  if (!response.ok) {
    throw new Error("Aiken blueprint is missing. Run `bun run contracts:build` before starting the app.");
  }
  const blueprint: unknown = await response.json();
  if (
    !blueprint ||
    typeof blueprint !== "object" ||
    !("validators" in blueprint) ||
    !Array.isArray(blueprint.validators)
  ) {
    throw new Error("The generated Aiken blueprint has an invalid format.");
  }
  return blueprint as Blueprint;
}

function findValidator(blueprint: Blueprint, suffix: string): string {
  const validator = blueprint.validators.find((item) => item.title.endsWith(suffix));
  if (!validator?.compiledCode) {
    throw new Error(`Aiken blueprint is missing validator ${suffix}. Rebuild the contracts.`);
  }
  return validator.compiledCode;
}

export async function getDeployment(): Promise<Deployment> {
  if (deployment) return deployment;

  const providerAddress = requiredEnv("NEXT_PUBLIC_PROVIDER_ADDRESS");
  const seed = getSeedReference();
  const providerAddressParts = deserializeAddress(providerAddress);
  if (!providerAddressParts.pubKeyHash) {
    throw new Error("NEXT_PUBLIC_PROVIDER_ADDRESS must have a public-key payment credential.");
  }

  const blueprint = await loadBlueprint();
  const registryCode = applyParamsToScript(
    findValidator(blueprint, ".registry_policy.mint"),
    [mOutputReference(seed.txHash, seed.outputIndex)],
  );
  const registryPolicy: PlutusScript = { code: registryCode, version: "V3" };
  const registryPolicyId = resolveScriptHash(registryCode, "V3");

  const stakeHash =
    providerAddressParts.stakeCredentialHash ||
    providerAddressParts.stakeScriptCredentialHash ||
    undefined;
  const providerAddressData = mPubKeyAddress(
    providerAddressParts.pubKeyHash,
    stakeHash,
    Boolean(providerAddressParts.stakeScriptCredentialHash),
  );
  const subscriptionCode = applyParamsToScript(
    findValidator(blueprint, ".subscription.mint"),
    [providerAddressData, registryPolicyId],
  );
  const subscription: PlutusScript = { code: subscriptionCode, version: "V3" };
  const subscriptionHash = resolveScriptHash(subscriptionCode, "V3");
  const scriptAddress = serializePlutusScript(subscription, undefined, NETWORK_ID).address;

  deployment = {
    providerAddress,
    registrySeed: seed,
    registryPolicy,
    registryPolicyId,
    subscription,
    subscriptionHash,
    scriptAddress,
    rewardAddress: serializeRewardAddress(subscriptionHash, true, NETWORK_ID),
    registryUnit: registryPolicyId + REGISTRY_TOKEN_NAME,
  };
  return deployment;
}
