// The real cube database, same signatures as lib/cube/fake.ts. Browser only (IndexedDB, localStorage).
import { openCubeLog, type CubeLog } from "../db";
import type { LetterRecord } from "../types";
import { type Box, createBox, seedCubeCount } from "./box";
import { demoLetters } from "./demo";
import { loadOrCreateBoxKey, saveBoxKey } from "./keys";
import { restoreBox } from "./restore";
import * as scrambles from "./scrambles";
import { getSolver } from "./solver";
import { createSyncer, type Syncer } from "./sync";
import type { Change, Entry, FlushResult, Role, SyncStatus, TreeNode } from "./types";

export { CorruptCubeError, WrongKeyError } from "./box";
export { explorerAddressUrl, explorerTxUrl } from "../solana/types";
export type * from "./types";

let log: CubeLog | null = null;
let box: Box | null = null;
let syncer: Syncer | null = null;
const demo = demoLetters(0);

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
}

export function loadTree(): Promise<TreeNode> {
  return getBox().loadTree();
}

export function createFolder(name: string, parentId: number): Promise<{ nodeId: number; entries: Entry[] }> {
  return getBox().createFolder(name, parentId);
}

export function fileLetter(record: LetterRecord, folderId: number): Promise<{ nodeId: number; entries: Entry[] }> {
  return getBox().fileLetter(record, folderId);
}

export function applyChange(nodeId: number, change: Change): Promise<{ entries: Entry[] }> {
  return getBox().applyChange(nodeId, change);
}

/**
 * "Play": send pending rows to Solana (signed on the server). Offline, it doesn't fail: it returns
 * queued: true and retries by itself when the connection is back.
 */
export async function flushSync(): Promise<FlushResult> {
  await getBox().ready;
  return getSyncer().flushSync();
}

export function cubeMoves(position: number): Promise<string[]> {
  return getBox().cubeMoves(position);
}

export function decodeCube(position: number): Promise<{ role: Role; nodeId: number; bytesHex: string }> {
  return getBox().decodeCube(position);
}

export function getLog(sinceSeq?: number): Promise<Entry[]> {
  return getBox().getLog(sinceSeq);
}

export function onEntries(callback: (entries: Entry[]) => void): () => void {
  return cubeLog().onEntries(callback);
}

export async function syncStatus(): Promise<SyncStatus> {
  await getBox().ready;
  return getSyncer().syncStatus();
}

export async function getOrCreateBoxKey(): Promise<Uint8Array> {
  return loadOrCreateBoxKey().key;
}

export function keyToScrambles(key: Uint8Array): Promise<[string, string]> {
  return scrambles.keyToScrambles(key, getSolver());
}

/** Rebuild the box from Solana. Replaces this browser's box (refuses if it has unsynced work). */
export async function restore(pair: [string, string]): Promise<TreeNode> {
  await box?.ready.catch(() => {}); // don't race a fresh box that's still seeding
  const { key, tree } = await restoreBox({
    scrambles: pair,
    log: cubeLog(),
    scratch: openCubeLog("cubicle-restore-check"),
    solver: getSolver(),
    seedCubes: seedCubeCount(demo),
  });
  saveBoxKey(key);
  syncer?.stop();
  box = null;
  syncer = null;
  return tree;
}
