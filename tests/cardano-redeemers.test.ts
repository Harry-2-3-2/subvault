import { describe, expect, test } from "bun:test";
import {
  registryMintRedeemer,
  subscribeRedeemer,
  subscriptionRedeemers,
} from "../lib/cardano/subscriptions";
import { mConStr0, mOutputReference } from "@meshsdk/core";

describe("Cardano Mesh redeemers", () => {
  test("uses constructor 0 for certificate and batch collect", () => {
    expect(subscriptionRedeemers.certificate).toEqual({ alternative: 0, fields: [] });
    expect(subscriptionRedeemers.batchCollect).toEqual({ alternative: 0, fields: [] });
  });

  test("includes the selected seed reference in registry mint redeemer", () => {
    const txHash = "ab".repeat(32);
    expect(registryMintRedeemer(txHash, 1)).toEqual(
      mConStr0([mOutputReference(txHash, 1)]),
    );
  });

  test("uses constructor 1 for pair burn and top up", () => {
    expect(subscriptionRedeemers.burnPair).toEqual({ alternative: 1, fields: [] });
    expect(subscriptionRedeemers.topUp).toEqual({ alternative: 1, fields: [] });
  });

  test("uses constructor 2 for charge and constructor 3 for cancel", () => {
    expect(subscriptionRedeemers.charge).toEqual({ alternative: 2, fields: [] });
    expect(subscriptionRedeemers.cancel).toEqual({ alternative: 3, fields: [] });
  });

  test("includes the owner key hash in subscribe and mint-pair redeemers", () => {
    expect(subscribeRedeemer("abcd")).toEqual({
      alternative: 0,
      fields: ["abcd"],
    });
  });
});
