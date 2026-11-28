// Demo seed switch. In .env.local:
//   NEXT_PUBLIC_DEMO_LETTERS=3   a brand-new box starts with the first 3 example letters
//   (unset)                      the real box starts with empty folders; the fake has all of them
// Only affects new boxes: to see it, open the app in a private window (or clear site data).
import { fixtureLetters } from "../fixtures";
import type { LetterRecord } from "../types";

export function demoLetters(defaultCount: number): LetterRecord[] {
  const raw = process.env.NEXT_PUBLIC_DEMO_LETTERS;
  const n = raw === undefined || raw === "" ? defaultCount : Number(raw);
  return fixtureLetters.slice(0, Number.isInteger(n) && n > 0 ? n : 0);
}
