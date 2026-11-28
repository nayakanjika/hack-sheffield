// Person 2: starts letterWorkflow and returns the Proposal waiting for approval.
import { NextResponse } from "next/server";
import { LetterError, startScan } from "@/mastra/letters";
import type { ApiError, ReadingLevel, ScanResponse } from "@/lib/types";

export const maxDuration = 180; // worst case: Gemini times out and every step falls back

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof Blob)) {
    return NextResponse.json<ApiError>({ error: "Missing 'image' file" }, { status: 400 });
  }
  if (image.size > MAX_BYTES) {
    return NextResponse.json<ApiError>({ error: "Image too large (max 8 MB)" }, { status: 413 });
  }
  const mimeType = image.type || "image/jpeg";
  if (!mimeType.startsWith("image/")) {
    return NextResponse.json<ApiError>({ error: "File must be an image" }, { status: 415 });
  }
  const language = (form?.get("language") as string) || "en";
  const readingLevel: ReadingLevel = form?.get("readingLevel") === "standard" ? "standard" : "simple";

  const base64 = Buffer.from(await image.arrayBuffer()).toString("base64");
  try {
    const result = await startScan({
      image: `data:${mimeType};base64,${base64}`,
      mimeType,
      language,
      readingLevel,
    });
    return NextResponse.json<ScanResponse>(result);
  } catch (err) {
    if (err instanceof LetterError) {
      return NextResponse.json<ApiError>({ error: err.message }, { status: err.status });
    }
    console.error("[scan]", err);
    return NextResponse.json<ApiError>({ error: "Something went wrong reading the letter." }, { status: 500 });
  }
}
