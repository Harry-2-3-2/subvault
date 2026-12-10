export type ProtocolState =
  | { kind: "loading"; message: string }
  | { kind: "unavailable"; message: string }
  | { kind: "uninitialized"; message: string }
  | { kind: "ready"; message: string };

export function getProtocolState(
  status: "loading" | "ready" | "unavailable",
  initialized: boolean,
  error?: string,
): ProtocolState {
  if (status === "loading") {
    return { kind: "loading", message: "Loading on-chain protocol state…" };
  }
  if (status === "unavailable") {
    return {
      kind: "unavailable",
      message: error || "Could not read the Preprod protocol state.",
    };
  }
  if (!initialized) {
    return {
      kind: "uninitialized",
      message: "The provider must initialize the on-chain registry before members can subscribe.",
    };
  }
  return { kind: "ready", message: "Protocol state loaded from Cardano Preprod." };
}
