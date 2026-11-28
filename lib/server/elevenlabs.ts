// Server-only. The SDK reads ELEVENLABS_API_KEY from process.env; Next.js loads .env.local at startup.
import "server-only";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

export const elevenlabs = new ElevenLabsClient();

/** eleven_v4: current default, 90+ languages, accepts languageCode. */
export const TTS_MODEL = "eleven_v4";
export const STT_MODEL = "scribe_v3";

export function voiceId(): string {
  const id = process.env.ELEVENLABS_VOICE_ID;
  if (!id) throw new Error("ELEVENLABS_VOICE_ID is not set");
  return id;
}

/** "en", "pl", "en-GB" -> "en". Returns undefined for anything that isn't a plain language code. */
export function isoLanguage(lang: string | null | undefined): string | undefined {
  const m = lang?.trim().toLowerCase().match(/^([a-z]{2,3})(?:[-_][a-z0-9]+)?$/);
  return m?.[1];
}
