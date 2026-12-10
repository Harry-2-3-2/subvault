import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { GET } from "../app/api/preprod/transactions/[hash]/route";

const originalFetch = globalThis.fetch;
const originalProjectId = process.env.BLOCKFROST_PREPROD_PROJECT_ID;

beforeEach(() => {
  process.env.BLOCKFROST_PREPROD_PROJECT_ID = "test-project-id";
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalProjectId === undefined) {
    delete process.env.BLOCKFROST_PREPROD_PROJECT_ID;
  } else {
    process.env.BLOCKFROST_PREPROD_PROJECT_ID = originalProjectId;
  }
});

describe("Blockfrost transaction verification route", () => {
  test("reports when the server-side project ID is missing", async () => {
    delete process.env.BLOCKFROST_PREPROD_PROJECT_ID;
    const hash = "aa".repeat(32);
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ hash }),
    });
    expect(response.status).toBe(503);
  });

  test("rejects an invalid transaction hash", async () => {
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ hash: "bad-hash" }),
    });
    expect(response.status).toBe(400);
  });

  test("returns pending for an unindexed transaction", async () => {
    globalThis.fetch = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
    const hash = "ab".repeat(32);
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ hash }),
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "pending" });
  });

  test("returns confirmed transaction evidence", async () => {
    const hash = "cd".repeat(32);
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ hash, block: "block-id", block_height: 123 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof fetch;

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ hash }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "confirmed",
      transactionHash: hash,
      blockHash: "block-id",
      blockHeight: 123,
    });
  });

  test("rejects incomplete Blockfrost confirmation data", async () => {
    const hash = "ef".repeat(32);
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ hash }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as unknown as typeof fetch;

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ hash }),
    });
    expect(response.status).toBe(502);
  });
});
