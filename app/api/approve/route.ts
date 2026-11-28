// Person 2: resumes the paused letterWorkflow run with the user's answer.
import { NextResponse } from "next/server";
import { LetterError, resumeApproval } from "@/mastra/letters";
import type { ApiError, ApproveRequest, ApproveResponse, DrawerKey } from "@/lib/types";

const DRAWERS: DrawerKey[] = ["money", "housing", "health", "legal", "other"];

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as ApproveRequest | null;
  if (!body?.runId || typeof body.approved !== "boolean") {
    return NextResponse.json<ApiError>({ error: "Expected { runId, approved }" }, { status: 400 });
  }
  if (body.edits?.drawer && !DRAWERS.includes(body.edits.drawer)) {
    return NextResponse.json<ApiError>({ error: "Unknown drawer" }, { status: 400 });
  }
  try {
    return NextResponse.json<ApproveResponse>(await resumeApproval(body));
  } catch (err) {
    if (err instanceof LetterError) {
      return NextResponse.json<ApiError>({ error: err.message }, { status: err.status });
    }
    console.error("[approve]", err);
    return NextResponse.json<ApiError>({ error: "Something went wrong filing the letter." }, { status: 500 });
  }
}
