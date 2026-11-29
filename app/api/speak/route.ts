// Person 2: ElevenLabs text-to-speech. Cached on disk by hash(model+voice+language+text),
// so each letter is only paid for once.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { elevenlabs, isoLanguage, SpeechNotConfiguredError, TTS_MODEL, voiceId } from "@/lib/server/elevenlabs";
import type { ApiError, SpeakRequest } from "@/lib/types";

const MAX_CHARS = 2500;
const CACHE_DIR = process.env.TTS_CACHE_DIR ?? path.join(process.cwd(), ".cache", "tts");

function audioResponse(buf: Buffer, key: string, hit: boolean) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(buf.length),
      "Cache-Control": "private, max-age=31536000, immutable",
      ETag: `"${key}"`,
      "X-Cache": hit ? "HIT" : "MISS",
    },
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as SpeakRequest | null;
  const text = body?.text?.trim();
  if (!text) return NextResponse.json<ApiError>({ error: "Expected { text, language }" }, { status: 400 });
  if (text.length > MAX_CHARS) {
    return NextResponse.json<ApiError>({ error: `Text too long (max ${MAX_CHARS} characters)` }, { status: 413 });
  }
  const language = isoLanguage(body?.language);

  let voice: string;
  let client: ReturnType<typeof elevenlabs>;
  try {
    client = elevenlabs();
    voice = voiceId();
  } catch (err) {
    if (!(err instanceof SpeechNotConfiguredError)) throw err;
    console.warn("[speak]", err.message);
    return NextResponse.json<ApiError>({ error: "Speech isn't set up on this server" }, { status: 503 });
  }

  const key = createHash("sha256").update(`${TTS_MODEL}\n${voice}\n${language ?? ""}\n${text}`).digest("hex");
  const file = path.join(CACHE_DIR, `${key}.mp3`);

  const cached = await readFile(file).catch(() => null);
  if (cached) return audioResponse(cached, key, true);

  try {
    const stream = await client.textToSpeech.convert(voice, {
      text,
      modelId: TTS_MODEL,
      outputFormat: "mp3_44100_64", // small files, fine for speech, cheap to cache offline
      ...(language ? { languageCode: language } : {}),
    });
    const audio = Buffer.from(await new Response(stream).arrayBuffer());

    await mkdir(CACHE_DIR, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, audio);
    await rename(tmp, file); // atomic, so a half-written file is never served

    return audioResponse(audio, key, false);
  } catch (err) {
    console.error("[speak] ElevenLabs error:", err);
    return NextResponse.json<ApiError>({ error: "Couldn't create audio right now." }, { status: 502 });
  }
}
