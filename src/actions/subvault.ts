import type { BrowserWallet } from "@meshsdk/core";
import type { VaultRecord } from "../types/subvault";
import { SubvaultTxBuilder } from "../txbuilders/subvault.txbuilder";

async function createBuilder(wallet: BrowserWallet): Promise<SubvaultTxBuilder> {
  const builder = new SubvaultTxBuilder({ wallet });
  await builder.initialize();
  return builder;
}

export async function initializeRegistry(wallet: BrowserWallet): Promise<string> {
  return (await createBuilder(wallet)).initializeRegistry();
}

export async function subscribe(wallet: BrowserWallet, budgetAda: string): Promise<string> {
  return (await createBuilder(wallet)).subscribe(budgetAda);
}

export async function topUp(
  wallet: BrowserWallet,
  vault: VaultRecord,
  amountAda: string,
): Promise<string> {
  return (await createBuilder(wallet)).topUp(vault, amountAda);
}

export async function cancel(
  wallet: BrowserWallet,
  vault: VaultRecord,
): Promise<string> {
  return (await createBuilder(wallet)).cancel(vault);
}

export async function charge(
  wallet: BrowserWallet,
  vaults: VaultRecord[],
): Promise<string> {
  return (await createBuilder(wallet)).charge(vaults);
}
