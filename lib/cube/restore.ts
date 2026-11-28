// Rebuild a box on this browser from the two scrambles alone.
import type { CubeLog } from "../db";
import { createBox, SEED_CUBES } from "./box";
import { deriveKeys } from "./keys";
import type { Solver } from "./moves";
import { scramblesToKey } from "./scrambles";
import { fetchBox } from "./sync";
import type { TreeNode } from "./types";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export async function restoreBox(opts: {
  scrambles: [string, string];
  log: CubeLog;
  /** Empty log used to check the download before touching `log`. */
  scratch: CubeLog;
  solver: Solver;
  /** Rows a fresh box writes by itself (folders + demo letters); these may be overwritten. */
  seedCubes?: number;
  fetch?: Fetch;
  baseUrl?: string;
}): Promise<{ key: Uint8Array; tree: TreeNode }> {
  const key = scramblesToKey(opts.scrambles);
  const { boxHash } = await deriveKeys(key);
  const remote = await fetchBox(boxHash, opts);
  if (!remote || !remote.entries.length) throw new Error("No box on Solana for these scrambles");

  // Check it decodes (key, checksums, letters) before replacing anything.
  await opts.scratch.replaceWithSynced(remote.entries);
  try {
    await createBox({ key, log: opts.scratch, solver: opts.solver }).loadTree();
  } finally {
    await opts.scratch.clear();
  }

  // A brand-new browser has only its own unsynced seed; anything beyond that is the user's work.
  const local = await opts.log.all();
  if (local.slice(opts.seedCubes ?? SEED_CUBES).some((e) => !e.synced)) {
    throw new Error("This browser has changes that aren't on Solana yet. Press Play first.");
  }

  await opts.log.replaceWithSynced(remote.entries);
  return { key, tree: await createBox({ key, log: opts.log, solver: opts.solver }).loadTree() };
}
