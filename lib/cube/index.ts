// The real cube database, same signatures as lib/cube/fake.ts. Browser only (IndexedDB, localStorage).
import { openCubeLog, type CubeLog } from "../db";
import { fixtureLetters } from "../fixtures";
import type { LetterRecord } from "../types";
import { type Box, createBox, seedCubeCount } from "./box";
import { demoLetters } from "./demo";
import { loadOrCreateBoxKey, saveBoxKey } from "./keys";
import { openBackup as openBackupBox, restoreBox } from "./restore";
import * as scrambles from "./scrambles";
import { getSolver } from "./solver";
import { createSyncer, type Syncer } from "./sync";
import type { Change, Entry, FlushResult, Role, SyncStatus, TreeNode } from "./types";

export { CorruptCubeError, WrongKeyError } from "./box";
export { BadScramblesError } from "./restore";
export { explorerAddressUrl, explorerTxUrl } from "../solana/types";
export type * from "./types";

let log: CubeLog | null = null;
let box: Box | null = null;
let syncer: Syncer | null = null;
let demo = demoLetters(0);
/** While startDemo swaps this browser to a fresh box, every call waits for it. */
let switching: Promise<unknown> = Promise.resolve();

function cubeLog(): CubeLog {
  log ??= openCubeLog();
  return log;
}

function getBox(): Box {
  box ??= createBox({ key: loadOrCreateBoxKey().key, log: cubeLog(), solver: getSolver(), demoLetters: demo });
  return box;
}

function getSyncer(): Syncer {
  syncer ??= createSyncer({ log: cubeLog(), boxHash: getBox().keys.then((k) => k.boxHash) });
  return syncer;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => syncer?.retryIfQueued());
  // Browsers throttle timers in hidden tabs, so the 15 s retry can stall; try again on return.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncer?.retryIfQueued();
  });

  // ?demo (3 letters) or ?demo=2 on any page: start as a fresh user. The flag is removed from the
  // address straight away, so a refresh keeps the demo box instead of making another.
  const url = new URL(window.location.href);
  const flag = url.searchParams.get("demo");
  if (flag !== null) {
    url.searchParams.delete("demo");
    window.history.replaceState(window.history.state, "", url);
    startDemo(flag === "" ? 3 : Number(flag)).catch((e) => console.error("Demo seed failed:", e));
  }
}

export async function loadTree(): Promise<TreeNode> {
  await switching;
  return getBox().loadTree();
}

export async function createFolder(name: string, parentId: number): Promise<{ nodeId: number; entries: Entry[] }> {
  await switching;
  return getBox().createFolder(name, parentId);
}

export async function fileLetter(record: LetterRecord, folderId: number): Promise<{ nodeId: number; entries: Entry[] }> {
  await switching;
  return getBox().fileLetter(record, folderId);
}

export async function applyChange(nodeId: number, change: Change): Promise<{ entries: Entry[] }> {
  await switching;
  return getBox().applyChange(nodeId, change);
}

/**
 * "Play": send pending rows to Solana (signed on the server). Offline, it doesn't fail: it returns
 * queued: true and retries by itself when the connection is back.
 */
export async function flushSync(): Promise<FlushResult> {
  await switching;
  await getBox().ready;
  return getSyncer().flushSync();
}

export async function cubeMoves(position: number): Promise<string[]> {
  await switching;
  return getBox().cubeMoves(position);
}

export async function decodeCube(position: number): Promise<{ role: Role; nodeId: number; bytesHex: string }> {
  await switching;
  return getBox().decodeCube(position);
}

export async function getLog(sinceSeq?: number): Promise<Entry[]> {
  await switching;
  return getBox().getLog(sinceSeq);
}

export function onEntries(callback: (entries: Entry[]) => void): () => void {
  return cubeLog().onEntries(callback);
}

export async function syncStatus(): Promise<SyncStatus> {
  await switching;
  await getBox().ready;
  return getSyncer().syncStatus();
}

export async function getOrCreateBoxKey(): Promise<Uint8Array> {
  await switching;
  return loadOrCreateBoxKey().key;
}

export function keyToScrambles(key: Uint8Array): Promise<[string, string]> {
  return scrambles.keyToScrambles(key, getSolver());
}

/** Rebuild the box from Solana. Replaces this browser's box (refuses if it has unsynced work). */
export async function restore(pair: [string, string]): Promise<TreeNode> {
  await switching;
  await box?.ready.catch(() => {}); // don't race a fresh box that's still seeding
  const { key, tree } = await restoreBox({
    scrambles: pair,
    log: cubeLog(),
    solver: getSolver(),
    seedCubes: seedCubeCount(demo),
  });
  saveBoxKey(key);
  syncer?.stop();
  box = null;
  syncer = null;
  return tree;
}

/**
 * Carer view: open someone's letters from their two scrambles, read-only and in memory. Nothing is
 * saved on this browser, and this browser's own box is untouched.
 */
export function openBackup(pair: [string, string]): Promise<TreeNode> {
  return openBackupBox({ scrambles: pair, solver: getSolver() });
}

/**
 * Live demo: become a brand-new user (new key, empty log) whose box starts with `count` example
 * letters (default 3). Replaces this browser's box, so back up the old key first if it matters.
 * Also triggered by ?demo or ?demo=N in the address.
 */
export function startDemo(count = 3): Promise<TreeNode> {
  const n = Number.isInteger(count) && count >= 0 ? Math.min(count, fixtureLetters.length) : 3;
  const run = switching.then(async () => {
    await box?.ready.catch(() => {});
    syncer?.stop();
    box = null;
    syncer = null;
    await cubeLog().clear();
    saveBoxKey(crypto.getRandomValues(new Uint8Array(16)));
    demo = fixtureLetters.slice(0, n);
  });
  switching = run.catch(() => {});
  return run.then(() => getBox().loadTree());
}
