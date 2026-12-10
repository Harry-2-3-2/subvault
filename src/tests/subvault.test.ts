import { describe, expect, test } from "bun:test";
import {
  mConStr0,
  mConStr1,
  mConStr2,
  mConStr3,
  mOutputReference,
} from "@meshsdk/core";
import { SubvaultTxBuilder } from "../txbuilders/subvault.txbuilder";
import {
  registryMintRedeemer,
  subscribeRedeemer,
  subscriptionRedeemers,
} from "../../lib/cardano/subscriptions";

describe("SubvaultTxBuilder architecture", () => {
  test("exposes one Mesh builder for every redeemer action", () => {
    expect(subscriptionRedeemers.burnPair).toEqual(mConStr1([]));
    expect(subscriptionRedeemers.topUp).toEqual(mConStr1([]));
    expect(subscriptionRedeemers.charge).toEqual(mConStr2([]));
    expect(subscriptionRedeemers.cancel).toEqual(mConStr3([]));
    expect(subscriptionRedeemers.batchCollect).toEqual(mConStr0([]));
  });

  test("includes the selected seed reference in the registry mint redeemer", () => {
    const txHash = "ab".repeat(32);
    expect(registryMintRedeemer(txHash, 1)).toEqual(
      mConStr0([mOutputReference(txHash, 1)]),
    );
  });

  test("subscribe redeemer includes the owner payment key", () => {
    expect(subscribeRedeemer("abcd")).toEqual(
      mConStr0(["abcd"]),
    );
  });

  test("txbuilder can be constructed with a BrowserWallet-shaped instance", () => {
    const wallet = {} as ConstructorParameters<typeof SubvaultTxBuilder>[0]["wallet"];
    const builder = new SubvaultTxBuilder({ wallet });
    expect(builder).toBeInstanceOf(SubvaultTxBuilder);
  });
});
