// The two calls the API routes make. Keeps Mastra details out of the routes.
import { mastra } from "./index";
import { NO_OUTPUT, NOT_LEGIBLE } from "./workflow";
import type { ApproveRequest, ApproveResponse, LetterRecord, Proposal, ReadingLevel } from "@/lib/types";

export class LetterError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const workflow = () => mastra.getWorkflow("letterWorkflow");

export async function startScan(input: {
  image: string;
  mimeType: string;
  language: string;
  readingLevel: ReadingLevel;
}): Promise<{ runId: string; proposal: Proposal }> {
  const run = await workflow().createRun();
  const result = await run.start({ inputData: input });

  if (result.status === "suspended") {
    // Workflow-level suspendPayload is keyed by step id.
    const proposal = (result.suspendPayload as { approval?: { proposal?: Proposal } })?.approval?.proposal;
    if (!proposal) throw new LetterError("Workflow paused without a proposal", 500);
    return { runId: run.runId, proposal };
  }
  if (result.status === "failed") {
    const msg = String(result.error?.message ?? result.error);
    if (msg.includes(NO_OUTPUT) || /high demand|overloaded|503|timeout|aborted/i.test(msg)) {
      console.warn("[scan] AI busy:", msg);
      throw new LetterError("The reading service is busy right now. Please try again in a minute.", 503);
    }
    if (msg.includes(NOT_LEGIBLE)) {
      throw new LetterError("We couldn't read a letter in that photo. Try again in good light.", 422);
    }
    console.error("[scan] workflow failed:", result.error);
    throw new LetterError("Something went wrong reading the letter.", 500);
  }
  throw new LetterError(`Unexpected workflow status: ${result.status}`, 500);
}

export async function resumeApproval(req: ApproveRequest): Promise<ApproveResponse> {
  const wf = workflow();
  const existing = await wf.getWorkflowRunById(req.runId);
  if (!existing) throw new LetterError("Unknown runId", 404);
  if (existing.status !== "suspended") throw new LetterError("This letter was already answered", 409);

  const run = await wf.createRun({ runId: req.runId });
  const result = await run.resume({
    step: "approval",
    resumeData: { approved: req.approved, edits: req.edits },
  });

  // Note: bail() in the approval step ends the run with status "success" and the bail value,
  // so a cancel is recognised from the request, not the status.
  if (!req.approved) return { cancelled: true };
  const record = result.status === "success" ? (result.result as LetterRecord | undefined) : undefined;
  if (record?.id) return { record };
  console.error("[approve] workflow ended with", result.status, result);
  throw new LetterError("Something went wrong filing the letter.", 500);
}
