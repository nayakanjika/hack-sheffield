// Primary model = Gemini (Google API). Fallback = OpenRouter, only if OPENROUTER_API_KEY is set.
// If Gemini is busy or times out, the same step is retried on the fallback model, and Gemini is
// skipped for the next minute so one busy spell doesn't add a timeout to every step.
import type { Agent } from "@mastra/core/agent";
import type { z } from "zod";

type ModelId = `${string}/${string}`;

export const PRIMARY_MODEL = (process.env.GEMINI_MODEL ?? "google/gemini-3.5-flash-lite") as ModelId;
export const FALLBACK_MODEL: ModelId | null = process.env.OPENROUTER_API_KEY
  ? ((process.env.FALLBACK_MODEL ?? "openrouter/anthropic/claude-haiku-5-5") as ModelId)
  : null;

export const NO_OUTPUT = "AI_NO_OUTPUT";

export interface AgentPair {
  name: string;
  primary: Agent;
  fallback: Agent | null;
}

type Input = Parameters<Agent["generate"]>[0];

const PRIMARY_COOLDOWN_MS = 60_000;
let primaryDownUntil = 0;

async function attempt<S extends z.ZodType>(agent: Agent, input: Input, schema: S, seconds: number) {
  const res = await agent.generate(input, {
    structuredOutput: { schema },
    modelSettings: { maxRetries: 1 },
    abortSignal: AbortSignal.timeout(seconds * 1000),
  });
  // On timeout/overload generate() returns object: undefined instead of throwing.
  return (res.object ?? null) as z.infer<S> | null;
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Structured generation with automatic fallback.
 * @param seconds [primary timeout, fallback timeout]
 */
export async function generateObject<S extends z.ZodType>(
  pair: AgentPair,
  input: Input,
  schema: S,
  [primarySeconds, fallbackSeconds]: [number, number],
): Promise<z.infer<S>> {
  let lastError = "no output";

  if (!pair.fallback || Date.now() >= primaryDownUntil) {
    try {
      const out = await attempt(pair.primary, input, schema, primarySeconds);
      if (out != null) return out;
    } catch (e) {
      lastError = why(e);
    }
    if (pair.fallback) {
      primaryDownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      console.warn(`[ai] ${pair.name}: ${PRIMARY_MODEL} busy/failed (${lastError}); using ${FALLBACK_MODEL}`);
    }
  }

  if (pair.fallback) {
    try {
      const out = await attempt(pair.fallback, input, schema, fallbackSeconds);
      if (out != null) return out;
      lastError = "fallback returned no output";
    } catch (e) {
      lastError = why(e);
    }
  }

  throw new Error(`${NO_OUTPUT}: ${pair.name} returned nothing (${lastError})`);
}
