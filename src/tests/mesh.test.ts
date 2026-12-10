import { beforeAll, describe, expect, test } from "@jest/globals";
import { MeshWallet, type BrowserWallet } from "@meshsdk/core";
import { SubvaultTxBuilder } from "../txbuilders/subvault.txbuilder";
import { getProvider } from "../lib/cardano/config";
import type { VaultRecord } from "../lib/cardano/subscriptions";
import { APP_NETWORK } from "@/constants/enviroments";

let meshWallet: MeshWallet;
const runCardanoIntegrationTests =
  process.env.RUN_CARDANO_INTEGRATION_TESTS === "true";

async function signSubmitAndConfirm(unsignedTx: string): Promise<string> {
  if (!/^(?:[0-9a-fA-F]{2})+$/.test(unsignedTx)) {
    throw new Error(
      `Unsigned transaction is not hex CBOR (length=${unsignedTx.length}, prefix=${unsignedTx.slice(0, 16)}).`,
    );
  }
  const signedTx = await meshWallet.signTx(unsignedTx, true);
  const txHash = await meshWallet.submitTx(signedTx);

  await new Promise<void>((resolve) => {
    getProvider().onTxConfirmed(txHash, resolve, 600);
  });

  return txHash;
}

(runCardanoIntegrationTests ? describe : describe.skip)("Subvault Cardano integration", () => {
  beforeAll(async () => {
    const mnemonic = process.env.APP_MNEMONIC?.trim();
    if (!mnemonic || mnemonic.split(/\s+/).length < 12) {
      throw new Error(
        "APP_MNEMONIC must contain a funded Preprod wallet mnemonic.",
      );
    }

    meshWallet = new MeshWallet({
      accountIndex: 0,
      networkId: 0,
      fetcher: getProvider(),
      submitter: getProvider(),
      key: {
        type: "mnemonic",
        words: mnemonic.split(/\s+/),
      },
    });
    await meshWallet.init();
  });
  test(
    "initializes the Subvault registry",
    async () => {
      const state = await new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      }).getVaults();
      if (state.initialized) {
        console.log("Registry is already initialized; skipping redundant initialization.");
        return;
      }
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const unsignedTx = await builder.initializeRegistry();
      const txHash = await signSubmitAndConfirm(unsignedTx);
      console.log("https://" + APP_NETWORK + ".cexplorer.io/tx/" + txHash);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  test(
    "subscribes to a vault",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const unsignedTx = await builder.subscribe("12");
      const txHash = await signSubmitAndConfirm(unsignedTx);
      console.log("https://" + APP_NETWORK + ".cexplorer.io/tx/" + txHash);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  test(
    "tops up a vault owned by the test wallet",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const vault = (await builder.getWalletVaults()).find(
        (item: VaultRecord) => item.ownerHash,
      );
      if (!vault) throw new Error("No vault owned by the test wallet is available.");

      const unsignedTx = await builder.topUp(vault, "1");
      const txHash = await signSubmitAndConfirm(unsignedTx);
      console.log("https://" + APP_NETWORK + ".cexplorer.io/tx/" + txHash);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  test(
    "cancels a vault owned by the test wallet",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const vault = (await builder.getWalletVaults()).at(0);
      if (!vault) throw new Error("No vault owned by the test wallet is available.");

      const unsignedTx = await builder.cancel(vault);
      const txHash = await signSubmitAndConfirm(unsignedTx);
      console.log("https://" + APP_NETWORK + ".cexplorer.io/tx/" + txHash);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  test(
    "charges due vaults",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const vaults = (await builder.getVaults()).vaults;
      const dueVaults = vaults.filter((vault) => vault.status === "due");
      if (!dueVaults.length) {
        throw new Error("No due or insufficient Subvault is available to charge.");
      }

      const unsignedTx = await builder.charge(dueVaults);
      const txHash = await signSubmitAndConfirm(unsignedTx);
      console.log("https://" + APP_NETWORK + ".cexplorer.io/tx/" + txHash);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );
});
