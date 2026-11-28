// STUB (Person 2): returns a fixture. Will resume the suspended letterWorkflow run.
import { NextResponse } from "next/server";
import { fixtureProposal } from "@/lib/fixtures";
import type { ApiError, ApproveRequest, ApproveResponse } from "@/lib/types";

function randomHexId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as ApproveRequest | null;
  if (!body?.runId || typeof body.approved !== "boolean") {
    return NextResponse.json<ApiError>({ error: "Expected { runId, approved }" }, { status: 400 });
  }
  if (!body.approved) return NextResponse.json<ApproveResponse>({ cancelled: true });

  return NextResponse.json<ApproveResponse>({
    record: {
      ...fixtureProposal,
      drawer: body.edits?.drawer ?? fixtureProposal.drawer,
      deadline: body.edits?.deadline !== undefined ? body.edits.deadline : fixtureProposal.deadline,
      id: randomHexId(),
      createdAt: new Date().toISOString(),
    },
  });
}
