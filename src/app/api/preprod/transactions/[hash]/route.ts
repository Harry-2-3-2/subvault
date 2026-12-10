const BLOCKFROST_PREPROD_API = "https://cardano-preprod.blockfrost.io/api/v0";

export async function GET(
  _request: Request,
  context: { params: Promise<{ hash: string }> },
) {
  const { hash } = await context.params;
  if (!/^[0-9a-f]{64}$/i.test(hash)) {
    return Response.json({ error: "Invalid transaction hash." }, { status: 400 });
  }

  const projectId =
    process.env.BLOCKFROST_PREPROD_PROJECT_ID?.trim() ||
    process.env.BLOCKFROST_API_KEY?.trim();
  if (!projectId) {
    return Response.json(
      { error: "Server-side Blockfrost Preprod project ID is not configured." },
      { status: 503 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${BLOCKFROST_PREPROD_API}/txs/${hash}`, {
      headers: { project_id: projectId },
      cache: "no-store",
    });
  } catch {
    return Response.json({ error: "Blockfrost Preprod could not be reached." }, { status: 502 });
  }

  if (upstream.status === 404) {
    return Response.json({ status: "pending" }, { status: 404 });
  }
  if (!upstream.ok) {
    return Response.json(
      { error: `Blockfrost returned HTTP ${upstream.status}.` },
      { status: 502 },
    );
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return Response.json({ error: "Blockfrost returned invalid JSON." }, { status: 502 });
  }
  if (!payload || typeof payload !== "object") {
    return Response.json({ error: "Blockfrost returned invalid transaction data." }, { status: 502 });
  }
  const transaction = payload as Record<string, unknown>;
  if (
    typeof transaction.hash !== "string" ||
    transaction.hash.toLowerCase() !== hash.toLowerCase() ||
    typeof transaction.block !== "string" ||
    !transaction.block ||
    typeof transaction.block_height !== "number" ||
    !Number.isSafeInteger(transaction.block_height)
  ) {
    return Response.json({ error: "Blockfrost returned incomplete transaction data." }, { status: 502 });
  }

  return Response.json(
    {
      status: "confirmed",
      transactionHash: transaction.hash,
      blockHash: transaction.block,
      blockHeight: transaction.block_height,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
