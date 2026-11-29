// Server-only. The SDK reads ELEVENLABS_API_KEY from process.env; Next.js loads .env.local at startup.
// The client is created lazily, on first use: `next build` loads every route, and creating it at
// import time would make the build fail for anyone without an ElevenLabs key.
import "server-only";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

/** eleven_v4: current default, 90+ languages, accepts languageCode. */
export const TTS_MODEL = "eleven_v4";
export const STT_MODEL = "scribe_v3";

export class SpeechNotConfiguredError extends Error {
  constructor(what: string) {
    super(`${what} is not set`);
  }
}

let client: ElevenLabsClient | null = null;

export function elevenlabs(): ElevenLabsClient {
  if (!process.env.ELEVENLABS_API_KEY) throw new SpeechNotConfiguredError("ELEVENLABS_API_KEY");
  client ??= new ElevenLabsClient();
  return client;
}

export function voiceId(): string {
  const id = process.env.ELEVENLABS_VOICE_ID;
  if (!id) throw new SpeechNotConfiguredError("ELEVENLABS_VOICE_ID");
  return id;
}

/** "en", "pl", "en-GB" -> "en". Returns undefined for anything that isn't a plain language code. */
export function isoLanguage(lang: string | null | undefined): string | undefined {
  const m = lang?.trim().toLowerCase().match(/^([a-z]{2,3})(?:[-_][a-z0-9]+)?$/);
  return m?.[1];
}
