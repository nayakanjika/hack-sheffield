// STUB (Person 2): returns a fixture. Will start letterWorkflow and return the suspend payload.
import { NextResponse } from "next/server";
import { fixtureProposal } from "@/lib/fixtures";
import type { ApiError, ReadingLevel, ScanResponse } from "@/lib/types";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof Blob)) {
    return NextResponse.json<ApiError>({ error: "Missing 'image' file" }, { status: 400 });
  }
  const language = (form?.get("language") as string) || "en";
  const readingLevel = ((form?.get("readingLevel") as string) || "simple") as ReadingLevel;

  return NextResponse.json<ScanResponse>({
    runId: `stub-${crypto.randomUUID()}`,
    proposal: { ...fixtureProposal, language, readingLevel },
  });
}
