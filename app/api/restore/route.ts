// STUB. Owner: Person 3 (Solana restore). Hosted by Person 2.
import { NextResponse } from "next/server";
import type { ApiError, RestoreResponse } from "@/lib/types";

export async function GET(req: Request) {
  const boxId = new URL(req.url).searchParams.get("boxId");
  if (!boxId) return NextResponse.json<ApiError>({ error: "Missing ?boxId=" }, { status: 400 });
  return NextResponse.json<RestoreResponse>({ letters: [] });
}
