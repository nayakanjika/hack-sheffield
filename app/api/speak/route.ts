// STUB (Person 2): returns 1s of silence so playback/caching code can be built.
// Will call ElevenLabs TTS and return audio/mpeg. Header X-Cubicle-Stub marks stub audio.
import { NextResponse } from "next/server";
import type { ApiError, SpeakRequest } from "@/lib/types";

function silentWav(seconds = 1, sampleRate = 8000): Uint8Array<ArrayBuffer> {
  const n = seconds * sampleRate;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, "data"); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128); // 8-bit PCM silence
  return new Uint8Array(buf);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as SpeakRequest | null;
  if (!body?.text) return NextResponse.json<ApiError>({ error: "Expected { text, language }" }, { status: 400 });
  return new Response(silentWav(), {
    headers: { "Content-Type": "audio/wav", "X-Cubicle-Stub": "1" },
  });
}
