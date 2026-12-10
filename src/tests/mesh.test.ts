import { describe, test, expect, beforeAll } from "bun:test";
import { MeshWallet, type BrowserWallet } from "@meshsdk/core";
import { SubvaultTxBuilder } from "../txbuilders/subvault.txbuilder";
import { getProvider } from "../lib/cardano/config";
import type { VaultRecord } from "../lib/cardano/subscriptions";

const runCardanoIntegrationTest =
  process.env.RUN_CARDANO_INTEGRATION_TESTS === "true" ? test : test.skip;

let meshWallet: MeshWallet;

async function signSubmitAndConfirm(unsignedTx: string): Promise<string> {
  const signedTx = await meshWallet.signTx(unsignedTx, true);
  const txHash = await meshWallet.submitTx(signedTx);

  await new Promise<void>((resolve) => {
    getProvider().onTxConfirmed(txHash, resolve, 600);
  });

  return txHash;
}

describe("Subvault Cardano integration", () => {
  beforeAll(async () => {
    const mnemonic = process.env.CARDANO_TEST_MNEMONIC?.trim();
    if (
      process.env.RUN_CARDANO_INTEGRATION_TESTS === "true" &&
      (!mnemonic || mnemonic.split(/\s+/).length < 12)
    ) {
      throw new Error(
        "CARDANO_TEST_MNEMONIC must contain a funded Preprod wallet mnemonic.",
      );
    }

    if (!mnemonic) return;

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
  runCardanoIntegrationTest(
    "initializes the Subvault registry",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const unsignedTx = await builder.initializeRegistry();
      const txHash = await signSubmitAndConfirm(unsignedTx);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  runCardanoIntegrationTest(
    "subscribes to a vault",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const unsignedTx = await builder.subscribe("10");
      const txHash = await signSubmitAndConfirm(unsignedTx);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  runCardanoIntegrationTest(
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
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  runCardanoIntegrationTest(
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
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );

  runCardanoIntegrationTest(
    "charges due vaults",
    async () => {
      const builder = new SubvaultTxBuilder({
        wallet: meshWallet as unknown as BrowserWallet,
      });
      await builder.initialize();

      const vaults = (await builder.getVaults()).vaults;
      const dueVaults = vaults.filter(
        (vault) => vault.status === "due" || vault.status === "insufficient",
      );
      if (!dueVaults.length) {
        throw new Error("No due or insufficient Subvault is available to charge.");
      }

      const unsignedTx = await builder.charge(dueVaults);
      const txHash = await signSubmitAndConfirm(unsignedTx);
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    },
    600_000,
  );
});
