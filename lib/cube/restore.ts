// Rebuild a box on this browser from the two scrambles alone, or open someone's backup in memory.
import { type CubeLog, openMemoryLog } from "../db";
import { createBox, SEED_CUBES } from "./box";
import { deriveKeys } from "./keys";
import type { Solver } from "./moves";
import { scramblesToKey } from "./scrambles";
import { fetchBox } from "./sync";
import type { TreeNode } from "./types";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The scrambles aren't valid moves, or no box on Solana matches them. */
export class BadScramblesError extends Error {
  name = "BadScramblesError";
}

/** The key and that box's entries on Solana. */
async function download(scrambles: [string, string], opts: { fetch?: Fetch; baseUrl?: string }) {
  let key: Uint8Array;
  try {
    key = scramblesToKey(scrambles);
  } catch (e) {
    throw new BadScramblesError(e instanceof Error ? e.message : String(e));
  }
  const { boxHash } = await deriveKeys(key);
  const remote = await fetchBox(boxHash, opts);
  if (!remote || !remote.entries.length) throw new BadScramblesError("No box on Solana for these scrambles");
  return { key, entries: remote.entries };
}

/**
 * Open someone's box read-only, in memory: nothing is written to this browser (no key, no
 * IndexedDB), so it's gone when the page closes. For a carer who was given the two scrambles.
 */
export async function openBackup(opts: {
  scrambles: [string, string];
  solver: Solver;
  fetch?: Fetch;
  baseUrl?: string;
}): Promise<TreeNode> {
  const { key, entries } = await download(opts.scrambles, opts);
  const log = openMemoryLog();
  await log.replaceWithSynced(entries);
  return createBox({ key, log, solver: opts.solver }).loadTree();
}

export async function restoreBox(opts: {
  scrambles: [string, string];
  log: CubeLog;
  /** Empty log used to check the download before touching `log`. Default: one in memory. */
  scratch?: CubeLog;
  solver: Solver;
  /** Rows a fresh box writes by itself (folders + demo letters); these may be overwritten. */
  seedCubes?: number;
  fetch?: Fetch;
  baseUrl?: string;
}): Promise<{ key: Uint8Array; tree: TreeNode }> {
  const { key, entries } = await download(opts.scrambles, opts);

  // Check it decodes (key, checksums, letters) before replacing anything.
  const scratch = opts.scratch ?? openMemoryLog();
  await scratch.replaceWithSynced(entries);
  try {
    await createBox({ key, log: scratch, solver: opts.solver }).loadTree();
  } finally {
    await scratch.clear();
  }

  // A brand-new browser has only its own unsynced seed; anything beyond that is the user's work.
  const local = await opts.log.all();
  if (local.slice(opts.seedCubes ?? SEED_CUBES).some((e) => !e.synced)) {
    throw new Error("This browser has changes that aren't on Solana yet. Press Play first.");
  }

  await opts.log.replaceWithSynced(entries);
  return { key, tree: await createBox({ key, log: opts.log, solver: opts.solver }).loadTree() };
}
