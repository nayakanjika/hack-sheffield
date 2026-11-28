// One box: a key + a CubeLog + a solver. Everything is derived from the log on demand;
// nothing decoded is ever written down.
import type { CubeLog } from "../db";
import { drawerLabel } from "../modes";
import type { DrawerKey, LetterRecord } from "../types";
import {
  buildRun,
  checksum,
  decodeHeader,
  decodeName,
  decodeStatus,
  decryptRecord,
  encodeHeader,
  encodeName,
  encryptedLength,
  encryptRecord,
  fromCubes,
  type Header,
  MAX_POSITION,
  MAX_TODOS,
  NAME_CUBES,
  type NodeRun,
  runLength,
  toCubes,
} from "./format";
import { bytesToHex, bytesToU64, encodeU64 } from "./codec";
import { deriveKeys, xor8 } from "./keys";
import { bytesToMoves, movesForChange, movesToBytes, type Solver } from "./moves";
import type { Change, Entry, Role, TreeNode } from "./types";

export class WrongKeyError extends Error {
  constructor() {
    super("This key doesn't open this box");
    this.name = "WrongKeyError";
  }
}

export class CorruptCubeError extends Error {
  constructor(
    message: string,
    readonly position: number,
  ) {
    super(`${message} (cube ${position})`);
    this.name = "CorruptCubeError";
  }
}

const SEED_FOLDERS: DrawerKey[] = ["money", "housing", "health", "legal", "other"];
/** Cubes written when a new box is seeded: root (3) + five folders (6 each). */
export const SEED_CUBES = 3 + SEED_FOLDERS.length * (2 + NAME_CUBES);

/** A node as laid out in cubes, before decrypting. */
export interface LaidOutNode {
  id: number;
  header: Header;
  cubes: { position: number; role: Role; bytes: Uint8Array }[];
}

/** Cubes a new box writes when seeded with these demo letters (letter sizes don't depend on the key). */
export function seedCubeCount(demoLetters: LetterRecord[] = []): number {
  return SEED_CUBES + demoLetters.reduce((sum, r) => sum + 3 + Math.ceil(encryptedLength(r) / 8), 0);
}

export function createBox(opts: {
  key: Uint8Array;
  log: CubeLog;
  solver: Solver;
  /** Letters a brand-new box files straight away (the demo seed). */
  demoLetters?: LetterRecord[];
}) {
  const { log, solver } = opts;
  const keysP = deriveKeys(opts.key);

  // Writes run one at a time, so positions are never handed out twice.
  let queue: Promise<unknown> = Promise.resolve();
  function exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  }

  async function writeRun(start: number, run: NodeRun): Promise<Entry[]> {
    if (start > MAX_POSITION) throw new RangeError("Box is full");
    const keys = await keysP;
    const rows: { position: number; moves: string }[] = [];
    for (let i = 0; i < run.cubes.length; i++) {
      const position = start + i;
      const masked = xor8(run.cubes[i].bytes, await keys.mask(position));
      rows.push({ position, moves: await bytesToMoves(masked, solver) });
    }
    return log.append(rows);
  }

  async function folderRun(name: string, parentId: number) {
    return buildRun("folder", parentId, encodeName(name), NAME_CUBES);
  }

  async function letterRun(record: LetterRecord, folderId: number) {
    if (record.todos.length > MAX_TODOS) throw new RangeError(`At most ${MAX_TODOS} to-dos`);
    const data = await encryptRecord(record, (await keysP).encKey);
    const status = { read: false, archived: false, todosDone: record.todos.map(() => false) };
    return buildRun("file", folderId, data, Math.ceil(data.length / 8), status);
  }

  const ready = exclusive(async () => {
    if ((await log.count()) > 0) return;
    const keys = await keysP;
    let next = await writeRun(0, await buildRun("folder", 0, keys.check, 1)).then((e) => e.length);
    const folders = new Map<DrawerKey, number>();
    for (const key of SEED_FOLDERS) {
      folders.set(key, next);
      next += (await writeRun(next, await folderRun(drawerLabel(key), 0))).length;
    }
    for (const record of opts.demoLetters ?? []) {
      next += (await writeRun(next, await letterRun(record, folders.get(record.drawer) ?? folders.get("other")!))).length;
    }
  });

  /** Replay the whole log once and walk the headers. Checks the key and every checksum. */
  async function layout(): Promise<LaidOutNode[]> {
    await ready;
    const keys = await keysP;
    const moves = new Map<number, string[]>();
    let maxPos = -1;
    for (const e of await log.all()) {
      (moves.get(e.position) ?? moves.set(e.position, []).get(e.position)!).push(e.moves);
      maxPos = Math.max(maxPos, e.position);
    }

    async function plain(position: number): Promise<Uint8Array> {
      const m = moves.get(position);
      if (!m) throw new CorruptCubeError("Missing cube", position);
      try {
        return xor8(movesToBytes(m), await keys.mask(position));
      } catch {
        // An unreadable root almost always means IndexedDB still holds rows from an older format.
        if (position === 0) throw new CorruptCubeError("Old local data from a previous version, clear site data for localhost", 0);
        throw new CorruptCubeError("Unreadable cube", position);
      }
    }

    const nodes: LaidOutNode[] = [];
    for (let p = 0; p <= maxPos; ) {
      const header = decodeHeader(await plain(p));
      if (!header) {
        if (p === 0) throw new WrongKeyError();
        throw new CorruptCubeError("Expected a header", p);
      }
      const len = runLength(header);
      const roles: Role[] = ["header"];
      if (header.kind === "file") roles.push("status");
      for (let i = 0; i < header.dataCount; i++) roles.push("data");
      roles.push("checksum");
      const cubes: LaidOutNode["cubes"] = [];
      for (let i = 0; i < len; i++) cubes.push({ position: p + i, role: roles[i], bytes: await plain(p + i) });
      const node = { id: p, header, cubes };

      const data = fromCubes(node.cubes.filter((c) => c.role === "data").map((c) => c.bytes), header.dataLength);
      if (p === 0) {
        const ok = header.kind === "folder" && header.parentId === 0 && header.dataLength === 8;
        if (!ok || !data.every((b, i) => b === keys.check[i])) throw new WrongKeyError();
      }
      const sum = await checksum(data);
      if (!sum.every((b, i) => b === cubes[len - 1].bytes[i])) throw new CorruptCubeError("Checksum failed", p);

      nodes.push(node);
      p += len;
    }
    return nodes;
  }

  async function loadTree(): Promise<TreeNode> {
    const keys = await keysP;
    const byId = new Map<number, TreeNode>();
    for (const n of await layout()) {
      if (n.header.deleted) continue;
      const data = fromCubes(n.cubes.filter((c) => c.role === "data").map((c) => c.bytes), n.header.dataLength);
      const node: TreeNode = {
        id: n.id,
        kind: n.header.kind,
        name: "",
        parentId: n.header.parentId,
        ownCubes: n.cubes.length,
        totalCubes: 0,
        cubes: n.cubes.map(({ position, role }) => ({ position, role })),
        children: [],
      };
      if (n.header.kind === "file") {
        try {
          node.record = await decryptRecord(data, keys.encKey);
        } catch {
          throw new CorruptCubeError("Letter won't decrypt", n.id);
        }
        node.name = node.record.sender;
        node.status = decodeStatus(n.cubes[1].bytes, node.record.todos.length);
      } else if (n.id !== 0) {
        node.name = decodeName(data);
      }
      byId.set(n.id, node);
    }

    for (const node of byId.values()) if (node.id !== 0) byId.get(node.parentId)?.children.push(node);
    // Children of deleted folders are unreachable from the root, so they drop out here.
    function size(node: TreeNode): number {
      node.children.sort((a, b) => a.id - b.id);
      node.totalCubes = node.ownCubes + node.children.reduce((sum, c) => sum + size(c), 0);
      return node.totalCubes;
    }
    const root = byId.get(0)!;
    size(root);
    return root;
  }

  async function liveFolder(nodes: LaidOutNode[], id: number) {
    const n = nodes.find((x) => x.id === id);
    if (!n || n.header.deleted || n.header.kind !== "folder") throw new Error(`No folder ${id}`);
  }

  function createFolder(name: string, parentId: number): Promise<{ nodeId: number; entries: Entry[] }> {
    return exclusive(async () => {
      const run = await folderRun(name, parentId);
      await liveFolder(await layout(), parentId);
      const nodeId = (await log.maxPosition()) + 1;
      return { nodeId, entries: await writeRun(nodeId, run) };
    });
  }

  function fileLetter(record: LetterRecord, folderId: number): Promise<{ nodeId: number; entries: Entry[] }> {
    return exclusive(async () => {
      await liveFolder(await layout(), folderId);
      const run = await letterRun(record, folderId);
      const nodeId = (await log.maxPosition()) + 1;
      return { nodeId, entries: await writeRun(nodeId, run) };
    });
  }

  /** Moves that turn one cube from its current plain bytes into new ones, or null if nothing changes. */
  async function rewrite(position: number, from: Uint8Array, to: Uint8Array) {
    if (from.every((b, i) => b === to[i])) return null;
    const mask = await (await keysP).mask(position);
    const state = (bytes: Uint8Array) => encodeU64(bytesToU64(xor8(bytes, mask)));
    return { position, moves: await movesForChange(state(from), state(to), solver) };
  }

  function applyChange(nodeId: number, change: Change): Promise<{ entries: Entry[] }> {
    return exclusive(async () => {
      const nodes = await layout();
      const node = nodes.find((n) => n.id === nodeId);
      if (!node || node.header.deleted) throw new Error(`No node ${nodeId}`);
      const cube = (role: Role, i = 0) => node.cubes.filter((c) => c.role === role)[i];
      const header = cube("header");
      const changes: { position: number; from: Uint8Array; to: Uint8Array }[] = [];
      const setHeader = (h: Header) => changes.push({ position: header.position, from: header.bytes, to: encodeHeader(h) });

      switch (change.type) {
        case "move": {
          if (nodeId === 0) throw new Error("Can't move the root");
          await liveFolder(nodes, change.parentId);
          // Walk up from the new parent: reaching this node would make a loop.
          for (let p = change.parentId; p !== 0; p = nodes.find((n) => n.id === p)!.header.parentId) {
            if (p === nodeId) throw new Error("Can't move a folder into itself");
          }
          setHeader({ ...node.header, parentId: change.parentId }); // header cube only
          break;
        }
        case "rename": {
          if (nodeId === 0 || node.header.kind !== "folder") throw new Error("Only folders can be renamed");
          const data = encodeName(change.name);
          toCubes(data, NAME_CUBES).forEach((to, i) => {
            const c = cube("data", i);
            changes.push({ position: c.position, from: c.bytes, to });
          });
          const sum = cube("checksum");
          changes.push({ position: sum.position, from: sum.bytes, to: await checksum(data) });
          setHeader({ ...node.header, dataLength: data.length });
          break;
        }
        case "todo":
        case "read":
        case "archive": {
          if (node.header.kind !== "file") throw new Error("Only letters have a status");
          const status = cube("status");
          const to = status.bytes.slice();
          if (change.type === "read") to[0] |= 1;
          else if (change.type === "archive") to[0] |= 2;
          else {
            const data = fromCubes(node.cubes.filter((c) => c.role === "data").map((c) => c.bytes), node.header.dataLength);
            const record = await decryptRecord(data, (await keysP).encKey);
            if (!Number.isInteger(change.index) || change.index < 0 || change.index >= record.todos.length) {
              throw new RangeError(`No to-do ${change.index}`);
            }
            const byte = 1 + (change.index >> 3);
            const bit = 1 << (change.index & 7);
            to[byte] = change.done ? to[byte] | bit : to[byte] & ~bit;
          }
          changes.push({ position: status.position, from: status.bytes, to });
          break;
        }
        case "delete":
          if (nodeId === 0) throw new Error("Can't delete the root");
          setHeader({ ...node.header, deleted: true });
          break;
      }

      const rows = [];
      for (const c of changes) {
        const row = await rewrite(c.position, c.from, c.to);
        if (row) rows.push(row);
      }
      return { entries: rows.length ? await log.append(rows) : [] };
    });
  }

  async function cubeMoves(position: number): Promise<string[]> {
    await ready;
    return (await log.forPosition(position)).map((e) => e.moves);
  }

  /** Role, owning node and unmasked bytes of one cube. */
  async function decodeCube(position: number): Promise<{ role: Role; nodeId: number; bytesHex: string }> {
    for (const n of await layout()) {
      const c = n.cubes.find((x) => x.position === position);
      if (c) return { role: c.role, nodeId: n.id, bytesHex: bytesToHex(c.bytes) };
    }
    throw new Error(`No cube at position ${position}`);
  }

  async function getLog(sinceSeq = 0): Promise<Entry[]> {
    await ready;
    return log.since(sinceSeq);
  }

  return {
    ready,
    keys: keysP,
    layout,
    loadTree,
    createFolder,
    fileLetter,
    applyChange,
    decodeCube,
    cubeMoves,
    getLog,
    onEntries: log.onEntries,
  };
}

export type Box = ReturnType<typeof createBox>;
