// Owner: Person 3 (Chris). Reads a box's whole cube log back from Solana.
import { NextResponse } from "next/server";
import { readBox } from "@/lib/solana/boxlog";
import { BOX_HASH_PATTERN, type BoxRestoreResponse } from "@/lib/solana/types";
import type { ApiError } from "@/lib/types";

export async function GET(req: Request) {
  const boxHash = new URL(req.url).searchParams.get("boxHash") ?? "";
  if (!BOX_HASH_PATTERN.test(boxHash)) {
    return NextResponse.json<ApiError>({ error: "Missing ?boxHash= (64 hex)" }, { status: 400 });
  }
  try {
    const { address, log } = await readBox(Buffer.from(boxHash, "hex"));
    if (!log) return NextResponse.json<ApiError>({ error: "No box on Solana for this key" }, { status: 404 });
    return NextResponse.json<BoxRestoreResponse>({ boxAddress: address.toBase58(), entries: log.entries });
  } catch (e) {
    console.error("restore failed", e);
    return NextResponse.json<ApiError>({ error: "Couldn't read from Solana." }, { status: 502 });
  }
}
