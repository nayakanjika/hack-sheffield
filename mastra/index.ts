import type { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { LibSQLStore } from "@mastra/libsql";
import { checker, explainer, reader } from "./agents";
import { ask } from "./ask";
import type { AgentPair } from "./generate";
import { letterWorkflow } from "./workflow";

// Register every agent (Gemini + fallback) so they show up in Mastra's tooling.
const agents: Record<string, Agent> = {};
for (const pair of [reader, explainer, checker, ask]) {
  agents[pair.primary.id] = pair.primary;
  if (pair.fallback) agents[pair.fallback.id] = pair.fallback;
}

export const mastra = new Mastra({
  agents,
  workflows: { letterWorkflow },
  // Paused runs are saved here, so approve still works after a server restart.
  // Runs are deleted once answered (see letters.ts), so letter photos don't pile up.
  storage: new LibSQLStore({
    id: "cubicle",
    url: process.env.MASTRA_DB_URL ?? "file:./mastra.db",
  }),
});

export type { AgentPair };
