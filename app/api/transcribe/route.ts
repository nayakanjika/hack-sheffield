// STUB (Person 2): fixed text. Will call ElevenLabs speech-to-text.
import { NextResponse } from "next/server";
import type { ApiError, TranscribeResponse } from "@/lib/types";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!(form?.get("audio") instanceof Blob)) {
    return NextResponse.json<ApiError>({ error: "Missing 'audio' file" }, { status: 400 });
  }
  return NextResponse.json<TranscribeResponse>({ text: "When do I need to pay my council tax?" });
}
