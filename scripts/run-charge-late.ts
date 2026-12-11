import { MeshWallet, deserializeAddress, type BrowserWallet } from "@meshsdk/core";
import { recordEvidence } from "./preprod-evidence";
import { getProvider } from "../src/lib/cardano/config";
import {
  feeForNextCycle,
  fetchVaultFromTransaction,
} from "../src/lib/cardano/subscriptions";
import { SubvaultTxBuilder } from "../src/txbuilders/subvault.txbuilder";

const subscriptionHash = process.argv[2];
if (!subscriptionHash || !/^[0-9a-f]{64}$/.test(subscriptionHash)) {
  throw new Error("Pass the 64-character subscription transaction hash.");
}

const mnemonic = process.env.APP_MNEMONIC?.trim();
const providerAddress = process.env.APP_WALLET_ADDRESS?.trim();
const projectId =
  process.env.BLOCKFROST_PREPROD_PROJECT_ID?.trim() ||
  process.env.BLOCKFROST_API_KEY?.trim();
if (!mnemonic || !providerAddress || !projectId) {
  throw new Error(
    "APP_MNEMONIC, APP_WALLET_ADDRESS and a Blockfrost project ID are required.",
  );
}
if (!deserializeAddress(providerAddress).pubKeyHash) {
  throw new Error("APP_WALLET_ADDRESS must have a public-key payment credential.");
}

const provider = getProvider();
const wallet = new MeshWallet({
  accountIndex: 0,
  networkId: 0,
  fetcher: provider,
  submitter: provider,
  key: { type: "mnemonic", words: mnemonic.split(/\s+/) },
});
const changeWallet = new MeshWallet({
  accountIndex: 1,
  networkId: 0,
  fetcher: provider,
  submitter: provider,
  key: { type: "mnemonic", words: mnemonic.split(/\s+/) },
});
await Promise.all([wallet.init(), changeWallet.init()]);

const baseAddress = await wallet.getChangeAddress();
const changeAddress = await changeWallet.getChangeAddress();
const collectionWallet = {
  getNetworkId: wallet.getNetworkId.bind(wallet),
  getChangeAddress: async () => changeAddress,
  getUsedAddresses: async () => [baseAddress, changeAddress],
  getUnusedAddresses: async () => [],
  getUtxos: wallet.getUtxos.bind(wallet),
  getCollateral: wallet.getCollateral.bind(wallet),
  getBalance: wallet.getBalance.bind(wallet),
  signTx: wallet.signTx.bind(wallet),
  submitTx: wallet.submitTx.bind(wallet),
} as unknown as BrowserWallet;

const vault = await fetchVaultFromTransaction(
  subscriptionHash,
);
if (vault.cycles !== 1 || feeForNextCycle(vault.cycles) !== BigInt(10_000_000)) {
  throw new Error("The subscription did not create a Bronze vault.");
}
if (vault.nextChargeAt > Date.now()) {
  throw new Error("The vault is not overdue.");
}
await wallet.init();

const txHash = await new SubvaultTxBuilder({
  wallet: collectionWallet,
}).charge([vault]);

const deadline = Date.now() + 600_000;
while (true) {
  const response = await fetch(
    `https://cardano-preprod.blockfrost.io/api/v0/txs/${txHash}`,
    { headers: { project_id: projectId }, cache: "no-store" },
  );
  if (response.ok) break;
  if (Date.now() >= deadline) {
    throw new Error(`Transaction ${txHash} was not confirmed within 10 minutes.`);
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 5_000));
}

const charged = await fetchVaultFromTransaction(txHash);
if (charged.cycles !== vault.cycles + 1) {
  throw new Error("The overdue charge did not advance exactly one cycle.");
}

const transactionResponse = await fetch(
  `https://cardano-preprod.blockfrost.io/api/v0/txs/${txHash}`,
  { headers: { project_id: projectId }, cache: "no-store" },
);
const transaction = (await transactionResponse.json()) as { fees?: string };
if (!transaction.fees) throw new Error("Blockfrost returned no fee.");

const redeemerResponse = await fetch(
  `https://cardano-preprod.blockfrost.io/api/v0/txs/${txHash}/redeemers`,
  { headers: { project_id: projectId }, cache: "no-store" },
);
const redeemers = (await redeemerResponse.json()) as Array<{
  unit_mem?: string;
  unit_steps?: string;
}>;
if (!Array.isArray(redeemers) || redeemers.length === 0) {
  throw new Error("Blockfrost returned no script execution units.");
}

const totals = redeemers.reduce(
  (sum, redeemer) => ({
    memory: sum.memory + BigInt(redeemer.unit_mem ?? "0"),
    cpu: sum.cpu + BigInt(redeemer.unit_steps ?? "0"),
  }),
  { memory: BigInt(0), cpu: BigInt(0) },
);
await recordEvidence("chargeLate", {
  txHash,
  feeLovelace: transaction.fees,
  exUnits: {
    memory: totals.memory.toString(),
    cpu: totals.cpu.toString(),
  },
  confirmedAt: new Date().toISOString(),
  explorerUrl: `https://preprod.cexplorer.io/tx/${txHash}`,
});
console.log(`https://preprod.cexplorer.io/tx/${txHash}`);
