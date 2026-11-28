// The real cube database, same signatures as lib/cube/fake.ts. Browser only (IndexedDB, localStorage).
import { openCubeLog, type CubeLog } from "../db";
import type { LetterRecord } from "../types";
import { type Box, createBox } from "./box";
import { loadOrCreateBoxKey } from "./keys";
import { getSolver } from "./solver";
import type { Change, Entry, Role, SyncStatus, TreeNode } from "./types";

export { CorruptCubeError, WrongKeyError } from "./box";
export type * from "./types";

let log: CubeLog | null = null;
let box: Box | null = null;

function cubeLog(): CubeLog {
  log ??= openCubeLog();
  return log;
}

function getBox(): Box {
  box ??= createBox({ key: loadOrCreateBoxKey().key, log: cubeLog(), solver: getSolver() });
  return box;
}

function notYet(name: string): never {
  throw new Error(`${name} isn't built yet: use lib/cube/fake.ts for now`);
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

export async function applyChange(nodeId: number, change: Change): Promise<{ entries: Entry[] }> {
  void nodeId;
  void change;
  return notYet("applyChange");
}

export async function flushSync(): Promise<{ signature: string | null }> {
  return notYet("flushSync");
}

export function cubeMoves(position: number): Promise<string[]> {
  return getBox().cubeMoves(position);
}

export async function decodeCube(position: number): Promise<{ role: Role; nodeId: number; bytesHex: string }> {
  void position;
  return notYet("decodeCube");
}

export function getLog(sinceSeq?: number): Promise<Entry[]> {
  return getBox().getLog(sinceSeq);
}

export function onEntries(callback: (entries: Entry[]) => void): () => void {
  return cubeLog().onEntries(callback);
}

export async function syncStatus(): Promise<SyncStatus> {
  return notYet("syncStatus");
}

export async function getOrCreateBoxKey(): Promise<Uint8Array> {
  return loadOrCreateBoxKey().key;
}

export async function keyToScrambles(key: Uint8Array): Promise<[string, string]> {
  void key;
  return notYet("keyToScrambles");
}

export async function restore(scrambles: [string, string]): Promise<TreeNode> {
  void scrambles;
  return notYet("restore");
}
