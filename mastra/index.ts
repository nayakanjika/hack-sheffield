import { Mastra } from "@mastra/core/mastra";
import { LibSQLStore } from "@mastra/libsql";
import { checkerAgent, explainerAgent, readerAgent } from "./agents";
import { askAgent } from "./ask";
import { letterWorkflow } from "./workflow";

export const mastra = new Mastra({
  agents: { readerAgent, explainerAgent, checkerAgent, askAgent },
  workflows: { letterWorkflow },
  // Paused runs are saved here, so approve still works after a server restart.
  storage: new LibSQLStore({
    id: "cubicle",
    url: process.env.MASTRA_DB_URL ?? "file:./mastra.db",
  }),
});
