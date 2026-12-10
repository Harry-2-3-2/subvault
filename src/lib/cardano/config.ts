import {
  applyParamsToScript,
  deserializeAddress,
  resolveScriptHash,
  serializePlutusScript,
  serializeRewardAddress,
  mPubKeyAddress,
  type PlutusScript,
} from "@meshsdk/core";
import { BlockfrostProvider } from "@meshsdk/provider";

const NETWORK_ID = 0;
const REGISTRY_TOKEN_NAME = "5355425641554c542d494e444558";

export const CIP68_100_PREFIX = "000643b0";
export const CIP68_222_PREFIX = "000de140";
export const BASE_CYCLE_FEE = BigInt(10_000_000);
export const MINIMUM_VAULT_LOVELACE = BigInt(2_000_000);

export type Deployment = {
  providerAddress: string;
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

let provider: BlockfrostProvider | undefined;
let deployment: Deployment | undefined;

export function getProvider(): BlockfrostProvider {
  if (!provider) {
    const projectId = process.env.NEXT_PUBLIC_BLOCKFROST_PREPROD_PROJECT_ID?.trim()
      || process.env.BLOCKFROST_PREPROD_PROJECT_ID?.trim()
      || process.env.BLOCKFROST_API_KEY?.trim();
    if (!projectId) {
      throw new Error(
        "Missing Blockfrost project ID. Set NEXT_PUBLIC_BLOCKFROST_PREPROD_PROJECT_ID or BLOCKFROST_PREPROD_PROJECT_ID.",
      );
    }
    provider = new BlockfrostProvider(projectId);
  }
  return provider;
}

export function getProviderPaymentKeyHash(): string {
  const hash = deserializeAddress(requiredEnv("APP_WALLET_ADDRESS")).pubKeyHash;
  if (!hash) throw new Error("The configured provider address must have a public-key payment credential.");
  return hash;
}

function requiredEnv(name: string): string {
  const value =
    name === "APP_WALLET_ADDRESS"
      ? process.env.NEXT_PUBLIC_APP_WALLET_ADDRESS?.trim() || process.env.APP_WALLET_ADDRESS?.trim()
      : process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env.local and configure it.`);
  return value;
}

async function loadBlueprint(): Promise<Blueprint> {
  if (typeof window === "undefined") {
    const blueprint = await import("../../../public/contracts/plutus.json");
    const validators = blueprint.default?.validators ?? blueprint.validators;
    if (!Array.isArray(validators)) {
      throw new Error("The generated Aiken blueprint has an invalid format.");
    }
    return { validators };
  }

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

  const providerAddress = requiredEnv("APP_WALLET_ADDRESS");
  const providerAddressParts = deserializeAddress(providerAddress);
  if (!providerAddressParts.pubKeyHash) {
    throw new Error("APP_WALLET_ADDRESS must have a public-key payment credential.");
  }

  const blueprint = await loadBlueprint();
  const registryCode = applyParamsToScript(
    findValidator(blueprint, ".registry_policy.mint"),
    [providerAddressParts.pubKeyHash, REGISTRY_TOKEN_NAME],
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
    [providerAddressData, registryPolicyId, REGISTRY_TOKEN_NAME],
  );
  const subscription: PlutusScript = { code: subscriptionCode, version: "V3" };
  const subscriptionHash = resolveScriptHash(subscriptionCode, "V3");
  const scriptAddress = serializePlutusScript(subscription, undefined, NETWORK_ID).address;

  deployment = {
    providerAddress,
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
