import { describe, expect, test } from "bun:test";
import { getProtocolState } from "../lib/cardano/protocol-state";

describe("protocol state presentation", () => {
  test("does not claim the registry is uninitialized while loading", () => {
    expect(getProtocolState("loading", false)).toEqual({
      kind: "loading",
      message: "Loading on-chain protocol state…",
    });
  });

  test("shows the chain error instead of an uninitialized registry state", () => {
    expect(getProtocolState("unavailable", false, "Missing provider address")).toEqual({
      kind: "unavailable",
      message: "Missing provider address",
    });
  });

  test("reports an uninitialized registry only after a successful read", () => {
    expect(getProtocolState("ready", false).kind).toBe("uninitialized");
    expect(getProtocolState("ready", true).kind).toBe("ready");
  });
});
