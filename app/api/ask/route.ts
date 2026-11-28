// STUB (Person 2): naive keyword match. Will be a small Gemini call.
import { NextResponse } from "next/server";
import type { ApiError, AskRequest, AskResponse } from "@/lib/types";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as AskRequest | null;
  if (!body?.question || !Array.isArray(body.letters)) {
    return NextResponse.json<ApiError>({ error: "Expected { question, letters, language }" }, { status: 400 });
  }
  const words = body.question.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const scored = body.letters
    .map((l) => {
      const hay = `${l.sender} ${l.letterType} ${l.summary}`.toLowerCase();
      return { l, score: words.filter((w) => hay.includes(w)).length };
    })
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ? scored[0].l : null;

  return NextResponse.json<AskResponse>({
    letterId: best?.id ?? null,
    answer: best ? `Here is your letter from ${best.sender}.` : "I couldn't find a matching letter.",
  });
}
