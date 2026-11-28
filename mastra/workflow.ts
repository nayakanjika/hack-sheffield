import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import {
  checkedSchema,
  draftSchema,
  drawerSchema,
  letterRecordSchema,
  proposalSchema,
  readerExtractSchema,
  readingLevelSchema,
  type Draft,
} from "./schemas";
import type { Proposal } from "@/lib/types";

export const NOT_LEGIBLE = "NOT_LEGIBLE";

/** Fail fast when Gemini is overloaded instead of retrying for minutes. */
const llm = (seconds: number) => ({
  modelSettings: { maxRetries: 1 },
  abortSignal: AbortSignal.timeout(seconds * 1000),
});

export const NO_OUTPUT = "AI_NO_OUTPUT";
/** generate() returns object: undefined (no throw) on timeout/overload. Turn that into an error. */
function need<T>(res: { object?: T; finishReason?: string; error?: unknown }, agent: string): T {
  if (res.object != null) return res.object;
  const why = res.error instanceof Error ? res.error.message : (res.finishReason ?? "unknown");
  throw new Error(`${NO_OUTPUT}: ${agent} returned nothing (${why})`);
}

const workflowInputSchema = z.object({
  /** data: URL of the compressed photo (image/jpeg). */
  image: z.string(),
  mimeType: z.string(),
  language: z.string(),
  readingLevel: readingLevelSchema,
});

const settingsSchema = z.object({ language: z.string(), readingLevel: readingLevelSchema });
const readOutputSchema = settingsSchema.extend({ extract: readerExtractSchema });
const explainOutputSchema = readOutputSchema.extend({ draft: draftSchema });
const editsSchema = z.object({
  drawer: drawerSchema.optional(),
  deadline: z.string().nullable().optional(),
});
const approvalOutputSchema = z.object({ proposal: proposalSchema, edits: editsSchema.optional() });

const READING_LEVEL_HINT = {
  simple: "very simple English-learner level: short sentences, common words",
  standard: "plain everyday language",
} as const;

// ---------- 1. Read: the only step that sees the image ----------

const readStep = createStep({
  id: "read",
  inputSchema: workflowInputSchema,
  outputSchema: readOutputSchema,
  execute: async ({ inputData, mastra }) => {
    const reader = mastra.getAgent("readerAgent");
    const res = await reader.generate(
      [
        {
          role: "user",
          content: [
            { type: "image", image: inputData.image, mimeType: inputData.mimeType },
            { type: "text", text: "Extract the facts from this document." },
          ],
        },
      ],
      { structuredOutput: { schema: readerExtractSchema }, ...llm(45) },
    );
    const extract = need(res, "reader");
    if (!extract.legible) throw new Error(NOT_LEGIBLE);
    return { extract, language: inputData.language, readingLevel: inputData.readingLevel };
  },
});

// ---------- 2. Explain: extract -> plain-language draft ----------

const explainStep = createStep({
  id: "explain",
  inputSchema: readOutputSchema,
  outputSchema: explainOutputSchema,
  execute: async ({ inputData, mastra }) => {
    const { extract, language, readingLevel } = inputData;
    const explainer = mastra.getAgent("explainerAgent");
    const res = await explainer.generate(
      `Write in language: ${language}
Reading level: ${READING_LEVEL_HINT[readingLevel]}
Today's date: ${new Date().toISOString().slice(0, 10)}

Extract (JSON):
${JSON.stringify(extract)}`,
      { structuredOutput: { schema: draftSchema }, ...llm(30) },
    );
    return { ...inputData, draft: need(res, "explainer") };
  },
});

// ---------- 3. Check: remove unsupported claims ----------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const cleanDate = (d: string | null | undefined) => (d && ISO_DATE.test(d) ? d : null);

/** Hard limits the prompts ask for, enforced in code. */
function normalise(draft: Draft): Draft {
  return {
    ...draft,
    todos: draft.todos.slice(0, 5).map((t) => ({ ...t, due: cleanDate(t.due) })),
    forms: draft.forms.slice(0, 5).map((f) => ({ ...f, due: cleanDate(f.due) })),
    flags: draft.flags.slice(0, 5),
    deadline: cleanDate(draft.deadline),
  };
}

const checkStep = createStep({
  id: "check",
  inputSchema: explainOutputSchema,
  outputSchema: proposalSchema,
  execute: async ({ inputData, mastra }) => {
    const { extract, draft, language, readingLevel } = inputData;
    const checker = mastra.getAgent("checkerAgent");
    const res = await checker.generate(
      `Source extract (JSON, the only source of truth):
${JSON.stringify(extract)}

Explanation to check (JSON):
${JSON.stringify(draft)}`,
      { structuredOutput: { schema: checkedSchema }, ...llm(30) },
    );
    const checked = need(res, "checker");
    if (checked.removed.length) {
      console.info("[checker] removed/changed:", checked.removed);
    }
    // The Checker verifies claims; the drawer is the Explainer's call (it sees the drawer labels).
    const proposal: Proposal = { ...normalise({ ...checked.draft, drawer: draft.drawer }), language, readingLevel };
    return proposal;
  },
});

// ---------- 4. Approval: human in the loop ----------

export const approvalStep = createStep({
  id: "approval",
  inputSchema: proposalSchema,
  suspendSchema: z.object({ proposal: proposalSchema }),
  resumeSchema: z.object({ approved: z.boolean(), edits: editsSchema.optional() }),
  outputSchema: approvalOutputSchema,
  execute: async ({ inputData, resumeData, suspend, bail }) => {
    if (!resumeData) return await suspend({ proposal: inputData });
    if (!resumeData.approved) return bail({ proposal: inputData });
    return { proposal: inputData, edits: resumeData.edits };
  },
});

// ---------- 5. Finalise: apply edits, assign id ----------

function randomHexId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const finaliseStep = createStep({
  id: "finalise",
  inputSchema: approvalOutputSchema,
  outputSchema: letterRecordSchema,
  execute: async ({ inputData: { proposal, edits } }) => ({
    ...proposal,
    drawer: edits?.drawer ?? proposal.drawer,
    deadline: edits?.deadline !== undefined ? cleanDate(edits.deadline) : proposal.deadline,
    id: randomHexId(),
    createdAt: new Date().toISOString(),
  }),
});

export const letterWorkflow = createWorkflow({
  id: "letterWorkflow",
  inputSchema: workflowInputSchema,
  outputSchema: letterRecordSchema,
})
  .then(readStep)
  .then(explainStep)
  .then(checkStep)
  .then(approvalStep)
  .then(finaliseStep)
  .commit();
