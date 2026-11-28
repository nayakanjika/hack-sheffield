// Owner: Person 3 (Chris). Mirrors a box's CubeLog onto Solana (box_log program).
// POST appends entries; GET ?boxHash= reports the box's address, entry count and latest signature.
import { NextResponse } from "next/server";
import {
  lastSignature,
  LowBalanceError,
  readBox,
  SolanaTimeoutError,
  SyncConflictError,
  syncBox,
} from "@/lib/solana/boxlog";
import {
  BOX_HASH_PATTERN,
  type BoxInfoResponse,
  type BoxSyncRequest,
  type BoxSyncResponse,
  isBoxEntry,
  MAX_SYNC_ENTRIES,
} from "@/lib/solana/types";
import type { ApiError } from "@/lib/types";

const error = (message: string, status: number) => NextResponse.json<ApiError>({ error: message }, { status });

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as BoxSyncRequest | null;
  if (!body || typeof body.boxHash !== "string" || !BOX_HASH_PATTERN.test(body.boxHash)) {
    return error("Expected { boxHash: 64 hex, from, entries }", 400);
  }
  if (!Number.isInteger(body.from) || body.from < 0) return error("`from` must be a whole number", 400);
  if (!Array.isArray(body.entries) || body.entries.length > MAX_SYNC_ENTRIES || !body.entries.every(isBoxEntry)) {
    return error(`Expected up to ${MAX_SYNC_ENTRIES} entries of { position, moves }`, 400);
  }

  try {
    const result = await syncBox(Buffer.from(body.boxHash, "hex"), body.from, body.entries);
    return NextResponse.json<BoxSyncResponse>(result);
  } catch (e) {
    if (e instanceof SyncConflictError) return error(e.message, 409);
    if (e instanceof SolanaTimeoutError) return error("Solana confirmation timed out", 504);
    if (e instanceof LowBalanceError) return error(e.message, 503);
    console.error("sync failed", e);
    return error("Couldn't write to Solana. Try again.", 502);
  }
}

export async function GET(req: Request) {
  const boxHash = new URL(req.url).searchParams.get("boxHash") ?? "";
  if (!BOX_HASH_PATTERN.test(boxHash)) return error("Missing ?boxHash= (64 hex)", 400);
  try {
    const { address, log } = await readBox(Buffer.from(boxHash, "hex"));
    return NextResponse.json<BoxInfoResponse>({
      boxAddress: address.toBase58(),
      count: log?.count ?? 0,
      lastSignature: log ? await lastSignature(address) : null,
    });
  } catch (e) {
    console.error("sync status failed", e);
    return error("Couldn't read from Solana.", 502);
  }
}
