// FAKE cube database, so the warehouse visuals can be built before the real one exists.
// Same signatures as the real lib/cube functions. State lives in memory and resets on reload.
// Moves are random but stable; decodeCube really replays them, so bytesHex is honest.
import { fixtureLetters } from "../fixtures";
import { drawerLabel } from "../modes";
import type { DrawerKey, LetterRecord } from "../types";
import { bytesToHex } from "./codec";
import { demoLetters } from "./demo";
import { movesToBytes } from "./moves";
import type { Change, Entry, FileStatus, FlushResult, Role, SyncStatus, TreeNode } from "./types";

export { explorerAddressUrl, explorerTxUrl } from "../solana/types";

type FakeNode = {
  id: number;
  kind: "folder" | "file";
  name: string;
  parentId: number;
  deleted: boolean;
  cubes: { position: number; role: Role }[];
  record?: LetterRecord;
  status?: FileStatus;
};

// Seeded PRNG (mulberry32) so the fake looks the same on every load.
let seed = 0x5eed;
function rand(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const FACES = ["U", "R", "F", "D", "L", "B"];
const SUFFIXES = ["", "2", "'"];
function randomMoves(count: number): string {
  const out: string[] = [];
  let last = -1;
  while (out.length < count) {
    const face = Math.floor(rand() * 6);
    if (face === last) continue;
    last = face;
    out.push(FACES[face] + SUFFIXES[Math.floor(rand() * 3)]);
  }
  return out.join(" ");
}

const nodes = new Map<number, FakeNode>();
const log: Entry[] = [];
const listeners = new Set<(entries: Entry[]) => void>();
let nextPosition = 0;
let lastSignature: string | null = null;

function append(position: number, moves: string, synced = false): Entry {
  const entry: Entry = { seq: log.length + 1, position, moves, synced };
  log.push(entry);
  return entry;
}

function emit(entries: Entry[]) {
  if (entries.length) for (const cb of listeners) cb(entries);
}

function allocate(kind: "folder" | "file", name: string, parentId: number, record?: LetterRecord): FakeNode {
  const dataCubes =
    kind === "folder"
      ? Math.max(1, Math.ceil(new TextEncoder().encode(name).length / 8))
      : Math.ceil((JSON.stringify(record).length * 0.55 + 28) / 8); // ~deflate + IV + tag
  const roles: Role[] = ["header", ...(kind === "file" ? (["status"] as Role[]) : []), ...Array<Role>(dataCubes).fill("data"), "checksum"];
  const id = nextPosition;
  const cubes = roles.map((role) => ({ position: nextPosition++, role }));
  const node: FakeNode = { id, kind, name, parentId, deleted: false, cubes, record };
  if (kind === "file") node.status = { read: false, archived: false, todosDone: (record?.todos ?? []).map(() => false) };
  nodes.set(id, node);
  return node;
}

function writeNew(node: FakeNode, synced: boolean): Entry[] {
  return node.cubes.map((c) => append(c.position, randomMoves(18 + Math.floor(rand() * 4)), synced));
}

function twist(position: number): Entry {
  return append(position, randomMoves(12 + Math.floor(rand() * 8)));
}

// Seed: root, the five drawers, and the fixture letters, all already synced.
(function seedBox() {
  writeNew(allocate("folder", "", 0), true);
  const folders = new Map<DrawerKey, number>();
  for (const key of ["money", "housing", "health", "legal", "other"] as DrawerKey[]) {
    const folder = allocate("folder", drawerLabel(key, "letters"), 0);
    writeNew(folder, true);
    folders.set(key, folder.id);
  }
  for (const record of demoLetters(fixtureLetters.length)) {
    writeNew(allocate("file", record.sender, folders.get(record.drawer)!, record), true);
  }
  lastSignature = "FakeSig1111111111111111111111111111111111111111111111111111111111111111111111111111111";
})();

function build(node: FakeNode): TreeNode {
  const children = [...nodes.values()]
    .filter((n) => n.parentId === node.id && n.id !== node.id && !n.deleted)
    .map(build);
  const ownCubes = node.cubes.length;
  return {
    id: node.id,
    kind: node.kind,
    name: node.name,
    parentId: node.parentId,
    ownCubes,
    totalCubes: ownCubes + children.reduce((sum, c) => sum + c.totalCubes, 0),
    cubes: node.cubes.map((c) => ({ ...c })),
    record: node.record && structuredClone(node.record),
    status: node.status && structuredClone(node.status),
    children,
  };
}

function getNode(nodeId: number): FakeNode {
  const node = nodes.get(nodeId);
  if (!node || node.deleted) throw new Error(`No node ${nodeId}`);
  return node;
}

export async function loadTree(): Promise<TreeNode> {
  return build(nodes.get(0)!);
}

export async function createFolder(name: string, parentId: number): Promise<{ nodeId: number; entries: Entry[] }> {
  if (getNode(parentId).kind !== "folder") throw new Error("Parent must be a folder");
  const node = allocate("folder", name, parentId);
  const entries = writeNew(node, false);
  emit(entries);
  return { nodeId: node.id, entries };
}

export async function fileLetter(record: LetterRecord, folderId: number): Promise<{ nodeId: number; entries: Entry[] }> {
  if (getNode(folderId).kind !== "folder") throw new Error("Letters go in folders");
  const node = allocate("file", record.sender, folderId, structuredClone(record));
  const entries = writeNew(node, false);
  emit(entries);
  return { nodeId: node.id, entries };
}

export async function applyChange(nodeId: number, change: Change): Promise<{ entries: Entry[] }> {
  const node = getNode(nodeId);
  const header = node.cubes[0].position;
  const statusCube = node.cubes.find((c) => c.role === "status")?.position;
  const entries: Entry[] = [];

  switch (change.type) {
    case "move":
      if (nodeId === 0) throw new Error("Can't move the root");
      if (getNode(change.parentId).kind !== "folder") throw new Error("Can only move into a folder");
      node.parentId = change.parentId;
      entries.push(twist(header)); // header cube only
      break;
    case "rename":
      node.name = change.name;
      for (const c of node.cubes) if (c.role === "data" || c.role === "checksum") entries.push(twist(c.position));
      break;
    case "todo":
      if (!node.status || statusCube === undefined) throw new Error("Only files have to-dos");
      node.status.todosDone[change.index] = change.done;
      entries.push(twist(statusCube));
      break;
    case "read":
    case "archive":
      if (!node.status || statusCube === undefined) throw new Error("Only files have a status");
      if (change.type === "read") node.status.read = true;
      else node.status.archived = true;
      entries.push(twist(statusCube));
      break;
    case "delete":
      if (nodeId === 0) throw new Error("Can't delete the root");
      node.deleted = true;
      entries.push(twist(header));
      break;
  }
  emit(entries);
  return { entries };
}

let queued = false;
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    if (queued) flushSync();
  });
}

function fakeSignature(): string {
  return "FakeSig" + randomMoves(30).replace(/[ '2]/g, "").padEnd(81, "x");
}

/** "Play": pretend to send every pending row to Solana (about 12 rows per transaction, like the real one). */
export async function flushSync(): Promise<FlushResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    queued = true; // waits; the "online" listener above retries
    return { signature: null, signatures: [], queued: true };
  }
  queued = false;
  const pending = log.filter((e) => !e.synced);
  if (!pending.length) return { signature: null, signatures: [], queued: false };
  for (const e of pending) e.synced = true;
  const signatures = Array.from({ length: Math.ceil(pending.length / 12) }, fakeSignature);
  lastSignature = signatures.at(-1)!;
  emit(pending.map((e) => ({ ...e })));
  return { signature: lastSignature, signatures, queued: false };
}

export async function cubeMoves(position: number): Promise<string[]> {
  return log.filter((e) => e.position === position).map((e) => e.moves);
}

export async function decodeCube(position: number): Promise<{ role: Role; nodeId: number; bytesHex: string }> {
  for (const node of nodes.values()) {
    const cube = node.cubes.find((c) => c.position === position);
    if (cube) return { role: cube.role, nodeId: node.id, bytesHex: bytesToHex(movesToBytes(await cubeMoves(position))) };
  }
  throw new Error(`No cube at position ${position}`);
}

export async function getLog(sinceSeq = 0): Promise<Entry[]> {
  return log.filter((e) => e.seq > sinceSeq).map((e) => ({ ...e }));
}

export function onEntries(callback: (entries: Entry[]) => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export async function syncStatus(): Promise<SyncStatus> {
  return {
    boxAddress: "FakeBox11111111111111111111111111111111111",
    lastSignature,
    unsyncedCount: log.filter((e) => !e.synced).length,
    queued,
  };
}

const FAKE_KEY = new Uint8Array([0xc0, 0xbe, 0x1c, 0x1e, 0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb]);

export async function getOrCreateBoxKey(): Promise<Uint8Array> {
  return FAKE_KEY.slice();
}

export async function keyToScrambles(key: Uint8Array): Promise<[string, string]> {
  void key;
  return ["R U2 F' L D2 B R' U F2 D' L2 B' U R2 F D L' B2", "F2 L U' R2 B D' F L2 U2 R' D B2 L' F' U D2 R B'"];
}

export async function restore(scrambles: [string, string]): Promise<TreeNode> {
  void scrambles;
  return loadTree();
}
