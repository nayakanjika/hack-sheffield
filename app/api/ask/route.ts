// Person 2: voice search. Picks the matching letterId (or null) plus a one-sentence spoken answer.
import { NextResponse } from "next/server";
import { askLetters } from "@/mastra/ask";
import type { ApiError, AskLetter, AskRequest, AskResponse } from "@/lib/types";

const MAX_LETTERS = 200;
const MAX_QUESTION = 500;
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as AskRequest | null;
  const question = body?.question?.trim();
  if (!question || !Array.isArray(body?.letters)) {
    return NextResponse.json<ApiError>({ error: "Expected { question, letters, language }" }, { status: 400 });
  }
  if (question.length > MAX_QUESTION) {
    return NextResponse.json<ApiError>({ error: "Question too long" }, { status: 413 });
  }
  if (body.letters.length === 0) {
    return NextResponse.json<AskResponse>({ letterId: null, answer: "You don't have any letters saved yet." });
  }

  // Only send the fields the model needs, trimmed, to keep the call small.
  const letters: AskLetter[] = body.letters.slice(0, MAX_LETTERS).map((l) => ({
    id: clip(l.id, 32),
    sender: clip(l.sender, 120),
    letterType: clip(l.letterType, 120),
    summary: clip(l.summary, 600),
    deadline: typeof l.deadline === "string" ? l.deadline.slice(0, 10) : null,
  }));

  try {
    return NextResponse.json<AskResponse>(await askLetters(question, letters, body.language || "en"));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[ask]", msg);
    const busy = /AI_NO_OUTPUT|high demand|overloaded|503|timeout|aborted/i.test(msg);
    return NextResponse.json<ApiError>(
      { error: busy ? "The search is busy right now. Please try again." : "Something went wrong searching." },
      { status: busy ? 503 : 500 },
    );
  }
}
