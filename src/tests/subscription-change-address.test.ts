import { describe, expect, test } from "@jest/globals";
import { mPubKeyAddress } from "@meshsdk/core";
import { findDistinctChangeAddress } from "../lib/cardano/subscriptions";

const PAYMENT_KEY_HASH = "00".repeat(28);

describe("provider collection change address", () => {
  test("uses a wallet address other than the provider address", async () => {
    const providerAddress = mPubKeyAddress(PAYMENT_KEY_HASH);
    const alternateAddress = mPubKeyAddress(PAYMENT_KEY_HASH, "11".repeat(28));

    await expect(
      findDistinctChangeAddress(
        {
          getChangeAddress: async () => providerAddress,
          getUsedAddresses: async () => [providerAddress],
          getUnusedAddresses: async () => [alternateAddress],
        },
        providerAddress,
      ),
    ).resolves.toBe(alternateAddress);
  });

  test("rejects an enterprise provider wallet without a second address", async () => {
    const providerAddress = mPubKeyAddress(PAYMENT_KEY_HASH);

    await expect(
      findDistinctChangeAddress(
        {
          getChangeAddress: async () => providerAddress,
          getUsedAddresses: async () => [providerAddress],
          getUnusedAddresses: async () => [providerAddress],
        },
        providerAddress,
      ),
    ).rejects.toThrow("provider wallet must expose a second address");
  });
});
