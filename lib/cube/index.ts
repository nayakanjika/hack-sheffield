// The real cube database, same signatures as lib/cube/fake.ts. Browser only (IndexedDB, localStorage).
import { openCubeLog, type CubeLog } from "../db";
import type { LetterRecord } from "../types";
import { type Box, createBox } from "./box";
import { loadOrCreateBoxKey, saveBoxKey } from "./keys";
import { restoreBox } from "./restore";
import * as scrambles from "./scrambles";
import { getSolver } from "./solver";
import { createSyncer, type Syncer } from "./sync";
import type { Change, Entry, Role, SyncStatus, TreeNode } from "./types";

export { CorruptCubeError, WrongKeyError } from "./box";
export type * from "./types";

let log: CubeLog | null = null;
let box: Box | null = null;
let syncer: Syncer | null = null;
/** Play was pressed but the sync failed (e.g. offline): retry when the connection comes back. */
let retryOnReconnect = false;

function cubeLog(): CubeLog {
  log ??= openCubeLog();
  return log;
}

function getBox(): Box {
  box ??= createBox({ key: loadOrCreateBoxKey().key, log: cubeLog(), solver: getSolver() });
  return box;
}

function getSyncer(): Syncer {
  syncer ??= createSyncer({ log: cubeLog(), boxHash: getBox().keys.then((k) => k.boxHash) });
  return syncer;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    if (retryOnReconnect) flushSync().catch(() => {});
  });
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

/** "Play": send pending rows to Solana. If it fails, it retries by itself when back online. */
export async function flushSync(): Promise<{ signature: string | null }> {
  await getBox().ready;
  try {
    const result = await getSyncer().flushSync();
    retryOnReconnect = false;
    return result;
  } catch (e) {
    retryOnReconnect = true;
    throw e;
  }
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
  const { key, tree } = await restoreBox({
    scrambles: pair,
    log: cubeLog(),
    scratch: openCubeLog("cubicle-restore-check"),
    solver: getSolver(),
  });
  saveBoxKey(key);
  box = null;
  syncer = null;
  retryOnReconnect = false;
  return tree;
}
