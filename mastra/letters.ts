// The two calls the API routes make. Keeps Mastra details out of the routes.
//
// Privacy: a paused run's saved state contains the letter photo and the extracted facts.
// We keep it only while the letter waits for approval, then delete it:
//   - right after approve / cancel
//   - right after a failed scan
//   - after PENDING_TTL if nobody ever answers (swept on each new scan)
// So the server never keeps a library of people's letters.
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

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const SWEEP_EVERY_MS = 10 * 60 * 1000;

const workflow = () => mastra.getWorkflow("letterWorkflow");

/** Delete a run's saved state (photo + extract). Never throws: deletion failure mustn't break the user's flow. */
async function forget(runId: string): Promise<void> {
  try {
    await workflow().deleteWorkflowRunById(runId);
  } catch (err) {
    console.error(`[privacy] couldn't delete run ${runId}:`, err);
  }
}

let lastSweep = 0;
/** Delete runs nobody answered within PENDING_TTL. Throttled; runs in the background. */
async function sweepAbandoned(): Promise<void> {
  if (Date.now() - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = Date.now();
  try {
    const { runs } = await workflow().listWorkflowRuns({ toDate: new Date(Date.now() - PENDING_TTL_MS) });
    for (const r of runs) await forget(r.runId);
    if (runs.length) console.info(`[privacy] deleted ${runs.length} abandoned run(s)`);
  } catch (err) {
    console.error("[privacy] sweep failed:", err);
  }
}

export async function startScan(input: {
  image: string;
  mimeType: string;
  language: string;
  readingLevel: ReadingLevel;
}): Promise<{ runId: string; proposal: Proposal }> {
  void sweepAbandoned();

  const run = await workflow().createRun();
  const result = await run.start({ inputData: input });

  if (result.status === "suspended") {
    // Workflow-level suspendPayload is keyed by step id.
    const proposal = (result.suspendPayload as { approval?: { proposal?: Proposal } })?.approval?.proposal;
    if (proposal) return { runId: run.runId, proposal };
    await forget(run.runId);
    throw new LetterError("Workflow paused without a proposal", 500);
  }

  await forget(run.runId);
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
  // Answered runs are deleted, so "not found" also covers "already answered" and "expired".
  if (!existing) throw new LetterError("This letter has expired or was already answered. Please scan it again.", 404);
  if (existing.status !== "suspended") {
    await forget(req.runId);
    throw new LetterError("This letter was already answered", 409);
  }

  const run = await wf.createRun({ runId: req.runId });
  try {
    const result = await run.resume({
      step: "approval",
      resumeData: { approved: req.approved, edits: req.edits },
    });

    // Note: bail() in the approval step ends the run with status "success" and the bail value,
    // so a cancel is recognised from the request, not the status.
    if (!req.approved) return { cancelled: true };
    const record = result.status === "success" ? (result.result as LetterRecord | undefined) : undefined;
    if (record?.id) return { record };
    console.error("[approve] workflow ended with", result.status);
    throw new LetterError("Something went wrong filing the letter.", 500);
  } finally {
    // The finished record goes back to the phone; nothing about the letter stays on the server.
    await forget(req.runId);
  }
}
