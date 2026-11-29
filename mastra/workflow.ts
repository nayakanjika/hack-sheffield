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
import { checker, explainer, reader } from "./agents";
import { generateObject } from "./generate";

export { NO_OUTPUT } from "./generate";
export const NOT_LEGIBLE = "NOT_LEGIBLE";

// [Gemini timeout, fallback timeout] in seconds. Gemini lite normally answers in 2-3 s.
const READ_TIMEOUTS: [number, number] = [25, 40];
const TEXT_TIMEOUTS: [number, number] = [15, 30];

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
  execute: async ({ inputData }) => {
    const extract = await generateObject(
      reader,
      [
        {
          role: "user",
          content: [
            inputData.mimeType === "application/pdf"
              ? {
                  // PDFs go to the model as a file part (base64 without the data: prefix);
                  // Gemini reads text and scanned pages, multi-page included.
                  type: "file" as const,
                  data: inputData.image.slice(inputData.image.indexOf(",") + 1),
                  mimeType: "application/pdf",
                  filename: "letter.pdf",
                }
              : { type: "image" as const, image: inputData.image, mimeType: inputData.mimeType },
            { type: "text", text: "Extract the facts from this document. If it has several pages, read all of them." },
          ],
        },
      ],
      readerExtractSchema,
      READ_TIMEOUTS,
    );
    if (!extract.legible) throw new Error(NOT_LEGIBLE);
    return { extract, language: inputData.language, readingLevel: inputData.readingLevel };
  },
});

// ---------- 2. Explain: extract -> plain-language draft ----------

const explainStep = createStep({
  id: "explain",
  inputSchema: readOutputSchema,
  outputSchema: explainOutputSchema,
  execute: async ({ inputData }) => {
    const { extract, language, readingLevel } = inputData;
    const draft = await generateObject(
      explainer,
      `Write in language: ${language}
Reading level: ${READING_LEVEL_HINT[readingLevel]}
Today's date: ${new Date().toISOString().slice(0, 10)}

Extract (JSON):
${JSON.stringify(extract)}`,
      draftSchema,
      TEXT_TIMEOUTS,
    );
    return { ...inputData, draft };
  },
});

// ---------- 3. Check: remove unsupported claims ----------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const cleanDate = (d: string | null | undefined) => (d && ISO_DATE.test(d) ? d : null);

/** Hard limits the prompts ask for, enforced in code. */
export function normalise(draft: Draft): Draft {
  const todos = draft.todos.slice(0, 5).map((t) => ({ ...t, due: cleanDate(t.due) }));
  const forms = draft.forms.slice(0, 5).map((f) => ({ ...f, due: cleanDate(f.due) }));
  // The model sometimes leaves `deadline` empty while a to-do has a date (e.g. "attend the appointment
  // on 16 Dec"). The deadline is the earliest date the reader must act by, so fall back to that.
  const dues = [...todos, ...forms].map((x) => x.due).filter((d): d is string => d !== null).sort();
  return {
    ...draft,
    todos,
    forms,
    flags: draft.flags.slice(0, 5),
    deadline: cleanDate(draft.deadline) ?? dues[0] ?? null,
  };
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9£$€%]+/g, " ").trim();

/**
 * Deterministic safety net for warnings. The Reader lists the letter's consequences (fines, losing a
 * right, court...) with exact quotes. A flag quoting one of them is a warning; if no flag covers any
 * consequence, add the first one (English only: the Reader writes in the letter's language).
 */
export function promoteWarnings(draft: Draft, consequences: { text: string; quote: string }[], language: string): Draft {
  if (!consequences.length) return draft;
  const quotes = consequences.map((c) => squash(c.quote)).filter((q) => q.length > 8);
  const matches = (quote: string) => {
    const q = squash(quote);
    return q.length > 8 && quotes.some((c) => c.includes(q) || q.includes(c));
  };
  const flags = draft.flags.map((f) => (f.kind === "info" && matches(f.quote) ? { ...f, kind: "warning" as const } : f));
  if (!flags.some((f) => f.kind === "warning") && language.toLowerCase().startsWith("en") && flags.length < 5) {
    const c = consequences[0];
    flags.unshift({ kind: "warning", text: c.text, quote: c.quote });
  }
  return { ...draft, flags };
}

const checkStep = createStep({
  id: "check",
  inputSchema: explainOutputSchema,
  outputSchema: proposalSchema,
  execute: async ({ inputData }) => {
    const { extract, draft, language, readingLevel } = inputData;
    const checked = await generateObject(
      checker,
      `Source extract (JSON, the only source of truth):
${JSON.stringify(extract)}

Explanation to check (JSON):
${JSON.stringify(draft)}`,
      checkedSchema,
      TEXT_TIMEOUTS,
    );
    if (checked.removed.length) {
      console.info("[checker] removed/changed:", checked.removed);
    }
    // The Checker verifies claims; the drawer is the Explainer's call (it sees the drawer labels).
    const reviewed = promoteWarnings({ ...checked.draft, drawer: draft.drawer }, extract.consequences, language);
    const proposal: Proposal = { ...normalise(reviewed), language, readingLevel };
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
