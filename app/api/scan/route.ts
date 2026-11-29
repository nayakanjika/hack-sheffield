// Person 2: starts letterWorkflow and returns the Proposal waiting for approval.
import { NextResponse } from "next/server";
import { LetterError, startScan } from "@/mastra/letters";
import type { ApiError, ReadingLevel, ScanResponse } from "@/lib/types";

export const maxDuration = 180; // worst case: Gemini times out and every step falls back

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const PDF_MAGIC = "%PDF-";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof Blob)) {
    return NextResponse.json<ApiError>({ error: "Missing 'image' file" }, { status: 400 });
  }
  const bytes = Buffer.from(await image.arrayBuffer());
  // Trust the file's first bytes, not the name or type the browser claims.
  const isPdf = bytes.subarray(0, PDF_MAGIC.length).toString("latin1") === PDF_MAGIC;
  const mimeType = isPdf ? "application/pdf" : image.type || "image/jpeg";
  if (!isPdf && !mimeType.startsWith("image/")) {
    return NextResponse.json<ApiError>({ error: "Please upload a photo or a PDF" }, { status: 415 });
  }
  const limit = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (bytes.length > limit) {
    return NextResponse.json<ApiError>(
      { error: `File too large (max ${limit / 1024 / 1024} MB for a ${isPdf ? "PDF" : "photo"})` },
      { status: 413 },
    );
  }
  const language = (form?.get("language") as string) || "en";
  const readingLevel: ReadingLevel = form?.get("readingLevel") === "standard" ? "standard" : "simple";

  const base64 = bytes.toString("base64");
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
