// STUB. Owner: Person 3 (Solana sync). Hosted by Person 2.
import { NextResponse } from "next/server";
import type { ApiError, SyncRequest, SyncResponse } from "@/lib/types";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as SyncRequest | null;
  if (!body?.boxId || !body.letterId || !Array.isArray(body.facelets)) {
    return NextResponse.json<ApiError>({ error: "Expected { boxId, letterId, facelets }" }, { status: 400 });
  }
  return NextResponse.json<SyncResponse>({ signature: null, complete: true });
}
