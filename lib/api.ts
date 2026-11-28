import { fakeProposal } from "@/lib/fixtures";
import type { Settings } from "@/lib/settings";
import type { Proposal } from "@/lib/types";

export interface ScanResult {
  runId: string;
  proposal: Proposal;
}

export async function scanLetter(
  image: Blob,
  language: string,
  readingLevel: Settings["readingLevel"],
): Promise<ScanResult> {
  if (process.env.NEXT_PUBLIC_FAKE_API === "1") {
    await new Promise((resolve) => setTimeout(resolve, 1500));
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
