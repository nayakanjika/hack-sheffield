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
  encodeName,
  encryptRecord,
  fromCubes,
  type Header,
  MAX_POSITION,
  MAX_TODOS,
  NAME_CUBES,
  type NodeRun,
  runLength,
} from "./format";
import { deriveKeys, xor8 } from "./keys";
import { bytesToMoves, movesToBytes, type Solver } from "./moves";
import type { Entry, Role, TreeNode } from "./types";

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

/** A node as laid out in cubes, before decrypting. */
export interface LaidOutNode {
  id: number;
  header: Header;
  cubes: { position: number; role: Role; bytes: Uint8Array }[];
}

export function createBox(opts: { key: Uint8Array; log: CubeLog; solver: Solver }) {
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

  const ready = exclusive(async () => {
    if ((await log.count()) > 0) return;
    const keys = await keysP;
    let next = await writeRun(0, await buildRun("folder", 0, keys.check, 1)).then((e) => e.length);
    for (const key of SEED_FOLDERS) {
      next += (await writeRun(next, await folderRun(drawerLabel(key), 0))).length;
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
      if (record.todos.length > MAX_TODOS) throw new RangeError(`At most ${MAX_TODOS} to-dos`);
      await liveFolder(await layout(), folderId);
      const data = await encryptRecord(record, (await keysP).encKey);
      const status = { read: false, archived: false, todosDone: record.todos.map(() => false) };
      const run = await buildRun("file", folderId, data, Math.ceil(data.length / 8), status);
      const nodeId = (await log.maxPosition()) + 1;
      return { nodeId, entries: await writeRun(nodeId, run) };
    });
  }

  async function cubeMoves(position: number): Promise<string[]> {
    await ready;
    return (await log.forPosition(position)).map((e) => e.moves);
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
    cubeMoves,
    getLog,
    onEntries: log.onEntries,
  };
}

export type Box = ReturnType<typeof createBox>;
