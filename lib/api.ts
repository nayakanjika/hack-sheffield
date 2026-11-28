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
