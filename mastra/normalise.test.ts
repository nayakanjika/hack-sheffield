import { describe, expect, it } from "vitest";
import type { Draft } from "./schemas";
import { normalise } from "./workflow";

const base: Draft = {
  sender: "Valley General Hospital",
  letterType: "Appointment",
  summary: "You have an appointment.",
  todos: [],
  forms: [],
  flags: [],
  drawer: "health",
  deadline: null,
};

describe("normalise", () => {
  it("uses the earliest to-do or form date when the model leaves the deadline empty", () => {
    const d = normalise({
      ...base,
      todos: [
        { text: "Go to the appointment", due: "2026-12-16" },
        { text: "Call if you can't come", due: null },
      ],
      forms: [{ name: "Questionnaire", action: "fill", due: "2026-12-14" }],
    });
    expect(d.deadline).toBe("2026-12-14");
  });

  it("keeps the model's deadline when it gave one, and drops invalid dates", () => {
    expect(normalise({ ...base, deadline: "2026-12-10", todos: [{ text: "x", due: "2026-12-01" }] }).deadline).toBe("2026-12-10");
    expect(normalise({ ...base, deadline: "next Tuesday", todos: [{ text: "x", due: "5 Jan" }] }).deadline).toBeNull();
  });

  it("stays null when nothing has a date", () => {
    expect(normalise(base).deadline).toBeNull();
  });
});

import type { Agent } from "@mastra/core/agent";
import { z } from "zod";
import { generateObject } from "./generate";
import { promoteWarnings } from "./workflow";

describe("promoteWarnings", () => {
  const consequences = [{ text: "The charge rises to £100", quote: "Reduced to £60 if paid within 14 days" }];
  const info = { kind: "info" as const, text: "Pay £60 within 14 days", quote: "Reduced to £60 if paid within 14 days" };

  it("turns a flag that quotes a consequence into a warning", () => {
    expect(promoteWarnings({ ...base, flags: [info] }, consequences, "en").flags[0].kind).toBe("warning");
  });

  it("adds the consequence as a warning when no flag covers it (English only)", () => {
    const other = { kind: "info" as const, text: "You can appeal", quote: "To appeal, complete the form" };
    expect(promoteWarnings({ ...base, flags: [other] }, consequences, "en").flags[0]).toMatchObject({ kind: "warning", quote: consequences[0].quote });
    expect(promoteWarnings({ ...base, flags: [other] }, consequences, "pl").flags).toEqual([other]);
  });

  it("changes nothing when the letter has no consequences", () => {
    expect(promoteWarnings({ ...base, flags: [info] }, [], "en").flags).toEqual([info]);
  });
});

describe("generateObject time limit", () => {
  const schema = z.object({ ok: z.boolean() });
  const hangs = { generate: () => new Promise(() => {}) } as unknown as Agent;
  const answers = { generate: async () => ({ object: { ok: true } }) } as unknown as Agent;

  it("gives up on a call that never answers and uses the fallback", async () => {
    const t = Date.now();
    const out = await generateObject({ name: "Test", primary: hangs, fallback: answers }, "hi", schema, [1, 1]);
    expect(out).toEqual({ ok: true });
    expect(Date.now() - t).toBeLessThan(2500);
  });

  it("fails within the limit when both hang", async () => {
    const t = Date.now();
    await expect(generateObject({ name: "Test", primary: hangs, fallback: hangs }, "hi", schema, [1, 1])).rejects.toThrow(/AI_NO_OUTPUT/);
    expect(Date.now() - t).toBeLessThan(3500);
  });
});
