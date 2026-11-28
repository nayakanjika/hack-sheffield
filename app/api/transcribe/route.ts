// Person 2: ElevenLabs speech-to-text for the hold-to-talk voice search.
import { NextResponse } from "next/server";
import { elevenlabs, isoLanguage, SpeechNotConfiguredError, STT_MODEL } from "@/lib/server/elevenlabs";
import type { ApiError, TranscribeResponse } from "@/lib/types";

const MAX_BYTES = 10 * 1024 * 1024; // ~ several minutes of compressed speech

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json<ApiError>({ error: "Missing 'audio' file" }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) {
    return NextResponse.json<ApiError>({ error: "Recording too long" }, { status: 413 });
  }
  const language = isoLanguage(form?.get("language") as string | null);

  try {
    const result = await elevenlabs().speechToText.convert({
      file: audio,
      modelId: STT_MODEL,
      noVerbatim: true, // drop "um", false starts and background sounds
      ...(language ? { languageCode: language } : {}),
    });
    const text = "text" in result && typeof result.text === "string" ? result.text.trim() : "";
    return NextResponse.json<TranscribeResponse>({ text });
  } catch (err) {
    if (err instanceof SpeechNotConfiguredError) {
      console.warn("[transcribe]", err.message);
      return NextResponse.json<ApiError>({ error: "Speech isn't set up on this server" }, { status: 503 });
    }
    console.error("[transcribe] ElevenLabs error:", err);
    return NextResponse.json<ApiError>({ error: "Couldn't understand the recording right now." }, { status: 502 });
  }
}
