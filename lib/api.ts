import { fakeProposal } from "@/lib/fixtures";
import type { Settings } from "@/lib/settings";
import type { Drawer, LetterRecord, Proposal } from "@/lib/types";

const FAKE = process.env.NEXT_PUBLIC_FAKE_API === "1";
const PENDING_KEY = "cubicle.pending";

export interface ScanResult {
  runId: string;
  proposal: Proposal;
}

export interface ApproveEdits {
  drawer?: Drawer;
  deadline?: string | null;
}

export type ApproveResult = { record: LetterRecord } | { cancelled: true };

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function scanLetter(
  image: Blob,
  language: string,
  readingLevel: Settings["readingLevel"],
): Promise<ScanResult> {
  if (FAKE) {
    await wait(1500);
    return { runId: "fake-run", proposal: fakeProposal() };
  }

  const body = new FormData();
  body.append("image", image, "letter.jpg");
  body.append("language", language);
  body.append("readingLevel", readingLevel);

  const res = await fetch("/api/scan", { method: "POST", body });
  if (!res.ok) {
    throw new Error(`Scan failed with status ${res.status}`);
  }
  return (await res.json()) as ScanResult;
}

/** Turns text into speech. Returns an audio/mpeg Blob. (Fake mode is handled by the caller.) */
export async function speak(text: string, language: string): Promise<Blob> {
  const res = await fetch("/api/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language }),
  });
  if (!res.ok) {
    throw new Error(`Speak failed with status ${res.status}`);
  }
  return await res.blob();
}

/** What voice search sends about each letter: no to-dos, flags or quotes. */
export interface AskLetter {
  id: string;
  sender: string;
  letterType: string;
  drawer: Drawer;
  deadline: string | null;
  summary: string;
}

export interface AskResult {
  letterId: string | null;
  answer: string;
}

export async function transcribe(audio: Blob): Promise<{ text: string }> {
  if (FAKE) {
    await wait(800);
    return { text: "When is my hospital appointment?" };
  }

  const body = new FormData();
  body.append("audio", audio, "question.webm");
  const res = await fetch("/api/transcribe", { method: "POST", body });
  if (!res.ok) {
    throw new Error(`Transcribe failed with status ${res.status}`);
  }
  return (await res.json()) as { text: string };
}

/** Fake-mode matcher: the letter with the most question words (3+ letters) in its fields. */
function fakeAsk(question: string, letters: AskLetter[]): AskResult {
  const words = question
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);
  let best: AskLetter | null = null;
  let bestScore = 0;
  for (const letter of letters) {
    const haystack = [letter.sender, letter.letterType.replace(/_/g, " "), letter.drawer, letter.summary]
      .join(" ")
      .toLowerCase();
    const score = words.filter((w) => haystack.includes(w)).length;
    if (score > bestScore) {
      best = letter;
      bestScore = score;
    }
  }
  return best
    ? { letterId: best.id, answer: `I think it's this one: ${best.sender}.` }
    : { letterId: null, answer: "Sorry, I couldn't find a letter that matches." };
}

export async function ask(question: string, letters: AskLetter[]): Promise<AskResult> {
  if (FAKE) {
    await wait(800);
    return fakeAsk(question, letters);
  }

  const res = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, letters }),
  });
  if (!res.ok) {
    throw new Error(`Ask failed with status ${res.status}`);
  }
  return (await res.json()) as AskResult;
}

export async function approveLetter(
  runId: string,
  approved: boolean,
  edits?: ApproveEdits,
): Promise<ApproveResult> {
  if (FAKE) {
    await wait(600);
    if (!approved) return { cancelled: true };

    const raw = sessionStorage.getItem(PENDING_KEY);
    const pending = raw ? (JSON.parse(raw) as ScanResult) : null;
    if (!pending || pending.runId !== runId) {
      throw new Error("No pending letter for this run");
    }
    return {
      record: {
        ...pending.proposal,
        ...edits,
        id: randomId(),
        createdAt: new Date().toISOString(),
      },
    };
  }

  const res = await fetch("/api/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runId, approved, edits }),
  });
  if (!res.ok) {
    throw new Error(`Approve failed with status ${res.status}`);
  }
  return (await res.json()) as ApproveResult;
}
