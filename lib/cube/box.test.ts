import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openCubeLog } from "../db";
import { fixtureLetters } from "../fixtures";
import { CorruptCubeError, createBox, seedCubeCount, WrongKeyError } from "./box";
import { demoLetters } from "./demo";
import { movesToBytes } from "./moves";
import { createLocalSolver } from "./solver";
import type { TreeNode } from "./types";

const solver = createLocalSolver();
let dbCount = 0;

function newKey() {
  return crypto.getRandomValues(new Uint8Array(16));
}

function freshBox(key = newKey()) {
  const log = openCubeLog(`test-${++dbCount}`);
  return { key, log, box: createBox({ key, log, solver }) };
}

function find(node: TreeNode, id: number): TreeNode | undefined {
  if (node.id === id) return node;
  for (const c of node.children) {
    const hit = find(c, id);
    if (hit) return hit;
  }
}

function checkSizes(node: TreeNode) {
  expect(node.ownCubes).toBe(node.cubes.length);
  expect(node.totalCubes).toBe(node.ownCubes + node.children.reduce((s, c) => s + c.totalCubes, 0));
  node.children.forEach(checkSizes);
}

describe("box", () => {
  it("a new box seeds the root and five folders", async () => {
    const { box, log } = freshBox();
    const root = await box.loadTree();
    expect(root).toMatchObject({ id: 0, kind: "folder", name: "", ownCubes: 3 });
    expect(root.children.map((c) => c.name)).toEqual(["Money", "Housing", "Health", "Legal", "Other"]);
    expect(root.children.every((c) => c.ownCubes === 6 && c.parentId === 0)).toBe(true);
    expect(root.totalCubes).toBe(3 + 5 * 6);
    expect(await log.count()).toBe(33); // one entry per cube
    checkSizes(root);
  }, 60_000);

  it("fileLetter then loadTree returns the identical record and correct sizes, also after a reload", async () => {
    const { box, key, log } = freshBox();
    const money = (await box.loadTree()).children[0];
    const record = fixtureLetters[0];

    const t = performance.now();
    const { nodeId, entries } = await box.fileLetter(record, money.id);
    const ms = performance.now() - t;
    console.log(`fileLetter: ${entries.length} cubes in ${ms.toFixed(0)} ms (${(ms / entries.length).toFixed(1)} ms/cube)`);

    expect(entries.map((e) => e.position)).toEqual(entries.map((_, i) => nodeId + i));
    expect(entries.every((e) => !e.synced && e.moves.split(" ").length <= 22)).toBe(true);

    for (const b of [box, createBox({ key, log, solver })]) {
      const root = await b.loadTree();
      const file = find(root, nodeId)!;
      expect(file.record).toEqual(record);
      expect(file).toMatchObject({ kind: "file", name: record.sender, parentId: money.id, ownCubes: entries.length });
      expect(file.status).toEqual({ read: false, archived: false, todosDone: record.todos.map(() => false) });
      expect(file.cubes.map((c) => c.role)).toEqual(["header", "status", ...Array(entries.length - 3).fill("data"), "checksum"]);
      expect(find(root, money.id)!.totalCubes).toBe(6 + entries.length);
      checkSizes(root);
    }
  }, 120_000);

  it("creates nested folders and rejects bad parents and long names", async () => {
    const { box } = freshBox();
    const legal = (await box.loadTree()).children[3];
    const { nodeId } = await box.createFolder("Tenancy 2026 ✓", legal.id);
    const { nodeId: fileId } = await box.fileLetter(fixtureLetters[1], nodeId);
    const tree = await box.loadTree();
    expect(find(tree, nodeId)).toMatchObject({ name: "Tenancy 2026 ✓", parentId: legal.id });
    expect(find(tree, nodeId)!.children.map((c) => c.id)).toEqual([fileId]);
    checkSizes(tree);

    await expect(box.createFolder("x".repeat(33), 0)).rejects.toThrow(/too long/);
    await expect(box.createFolder("Inside a letter", fileId)).rejects.toThrow(/No folder/);
    await expect(box.fileLetter(fixtureLetters[0], 9999)).rejects.toThrow(/No folder/);
  }, 120_000);

  it("a wrong key fails the root check", async () => {
    const { box, log } = freshBox();
    await box.ready;
    await expect(createBox({ key: newKey(), log, solver }).loadTree()).rejects.toBeInstanceOf(WrongKeyError);
  }, 60_000);

  it("a changed cube fails its checksum", async () => {
    const { box, log } = freshBox();
    const { nodeId } = await box.fileLetter(fixtureLetters[2], (await box.loadTree()).children[2].id);
    // Most twists land above 2^64 - 1 and are unreadable outright; pick one that still decodes,
    // so only the checksum can catch it.
    const position = nodeId + 4; // a data cube
    const history = await box.cubeMoves(position);
    const twist = ["R", "U", "F", "D", "L", "B", "R U", "F D", "L B"].find((m) => {
      try {
        movesToBytes([...history, m]);
        return true;
      } catch {
        return false;
      }
    })!;
    await log.append([{ position, moves: twist }]);
    const err = await box.loadTree().catch((e) => e);
    expect(err).toBeInstanceOf(CorruptCubeError);
    expect(err.message).toMatch(/Checksum failed/);
    expect(err.position).toBe(nodeId);
  }, 120_000);

  it("a cube twisted out of range is unreadable", async () => {
    const { box, log } = freshBox();
    await box.ready;
    const history = await box.cubeMoves(7); // Money's first name cube
    const twist = ["R", "U", "F", "D", "L", "B", "R U", "F D", "L B"].find((m) => {
      try {
        movesToBytes([...history, m]);
        return false;
      } catch {
        return true;
      }
    })!;
    await log.append([{ position: 7, moves: twist }]);
    await expect(box.loadTree()).rejects.toMatchObject({ name: "CorruptCubeError", position: 7 });
  }, 60_000);

  it("onEntries fires for appended rows", async () => {
    const { box, log } = freshBox();
    await box.ready;
    const seen: number[] = [];
    const off = box.onEntries((e) => seen.push(...e.map((x) => x.position)));
    const { entries } = await box.createFolder("Bank", 0);
    off();
    expect(seen).toEqual(entries.map((e) => e.position));
    expect(await log.maxPosition()).toBe(entries.at(-1)!.position);
  }, 60_000);
});

describe("applyChange", () => {
  it("moving a node changes only its header cube and updates sizes on reload", async () => {
    const { box, key, log } = freshBox();
    const [money, housing] = (await box.loadTree()).children;
    const { nodeId, entries: filed } = await box.fileLetter(fixtureLetters[0], money.id);
    const before = new Map<number, string[]>();
    for (let p = 0; p <= filed.at(-1)!.position; p++) before.set(p, await box.cubeMoves(p));

    const { entries } = await box.applyChange(nodeId, { type: "move", parentId: housing.id });
    expect(entries.map((e) => e.position)).toEqual([nodeId]);
    for (const [p, moves] of before) {
      expect(await box.cubeMoves(p)).toEqual(p === nodeId ? [...moves, entries[0].moves] : moves);
    }

    const tree = await createBox({ key, log, solver }).loadTree(); // reload
    expect(find(tree, nodeId)!.parentId).toBe(housing.id);
    expect(find(tree, money.id)!.totalCubes).toBe(6);
    expect(find(tree, housing.id)!.totalCubes).toBe(6 + filed.length);
    expect(find(tree, nodeId)!.record).toEqual(fixtureLetters[0]);
    checkSizes(tree);
  }, 120_000);

  it("refuses moves that make no sense", async () => {
    const { box } = freshBox();
    const legal = (await box.loadTree()).children[3];
    const { nodeId: inner } = await box.createFolder("Inner", legal.id);
    await expect(box.applyChange(legal.id, { type: "move", parentId: inner })).rejects.toThrow(/into itself/);
    await expect(box.applyChange(legal.id, { type: "move", parentId: legal.id })).rejects.toThrow(/into itself/);
    await expect(box.applyChange(0, { type: "move", parentId: legal.id })).rejects.toThrow(/root/);
    expect((await box.applyChange(inner, { type: "move", parentId: legal.id })).entries).toEqual([]); // already there
  }, 60_000);

  it("renames a folder, rewriting only the cubes that change", async () => {
    const { box } = freshBox();
    const money = (await box.loadTree()).children[0];
    const { entries } = await box.applyChange(money.id, { type: "rename", name: "Mone" });
    // "Money" -> "Mone": header (length), first name cube, checksum.
    expect(entries.map((e) => e.position)).toEqual([money.id + 1, money.id + 5, money.id]);
    expect((await box.loadTree()).children[0].name).toBe("Mone");
    await box.applyChange(money.id, { type: "rename", name: "Bills and money, 2026–27" });
    expect((await box.loadTree()).children[0].name).toBe("Bills and money, 2026–27");
    await expect(box.applyChange(money.id, { type: "rename", name: "x".repeat(33) })).rejects.toThrow(/too long/);
  }, 60_000);

  it("to-do, read and archive twist only the status cube", async () => {
    const { box } = freshBox();
    const money = (await box.loadTree()).children[0];
    const record = fixtureLetters[0]; // 2 to-dos
    const { nodeId } = await box.fileLetter(record, money.id);
    const statusCube = nodeId + 1;

    for (const change of [
      { type: "todo", index: 1, done: true },
      { type: "read" },
      { type: "archive" },
    ] as const) {
      const { entries } = await box.applyChange(nodeId, change);
      expect(entries.map((e) => e.position)).toEqual([statusCube]);
    }
    expect((await box.applyChange(nodeId, { type: "read" })).entries).toEqual([]); // no change, no twist
    expect(find(await box.loadTree(), nodeId)!.status).toEqual({ read: true, archived: true, todosDone: [false, true] });

    await box.applyChange(nodeId, { type: "todo", index: 1, done: false });
    expect(find(await box.loadTree(), nodeId)!.status!.todosDone).toEqual([false, false]);
    await expect(box.applyChange(nodeId, { type: "todo", index: 2, done: true })).rejects.toThrow(/No to-do/);
    await expect(box.applyChange(money.id, { type: "read" })).rejects.toThrow(/Only letters/);
  }, 120_000);

  it("delete hides the node (and anything inside it) and fixes sizes", async () => {
    const { box } = freshBox();
    const other = (await box.loadTree()).children[4];
    const { nodeId: folder } = await box.createFolder("Old", other.id);
    const { nodeId: file } = await box.fileLetter(fixtureLetters[2], folder);
    const { entries } = await box.applyChange(folder, { type: "delete" });
    expect(entries.map((e) => e.position)).toEqual([folder]);
    const tree = await box.loadTree();
    expect(find(tree, folder)).toBeUndefined();
    expect(find(tree, file)).toBeUndefined();
    expect(find(tree, other.id)!.totalCubes).toBe(6);
    checkSizes(tree);
    await expect(box.applyChange(folder, { type: "read" })).rejects.toThrow(/No node/);
    await expect(box.applyChange(0, { type: "delete" })).rejects.toThrow(/root/);
  }, 120_000);

  it("decodeCube shows role, node and unmasked bytes", async () => {
    const { box } = freshBox();
    const money = (await box.loadTree()).children[0];
    expect(await box.decodeCube(money.id)).toEqual({ role: "header", nodeId: money.id, bytesHex: "c000000004000005" });
    expect(await box.decodeCube(money.id + 1)).toEqual({
      role: "data",
      nodeId: money.id,
      bytesHex: Buffer.from("Money\0\0\0").toString("hex"),
    });
  }, 60_000);
});

describe("demo seed", () => {
  it("a new box can start with a few example letters, filed in their drawers", async () => {
    const demo = fixtureLetters.slice(0, 3);
    const log = openCubeLog(`test-${++dbCount}`);
    const box = createBox({ key: newKey(), log, solver, demoLetters: demo });
    const tree = await box.loadTree();
    const files = tree.children.flatMap((f) => f.children.map((c) => ({ folder: f.name, record: c.record })));
    expect(files.map((f) => f.record)).toEqual(demo);
    expect(files.map((f) => f.folder)).toEqual(["Money", "Housing", "Health"]);
    expect(await log.count()).toBe(seedCubeCount(demo)); // restore relies on this
    checkSizes(tree);
  }, 120_000);

  it("demoLetters() reads NEXT_PUBLIC_DEMO_LETTERS", () => {
    const old = process.env.NEXT_PUBLIC_DEMO_LETTERS;
    try {
      delete process.env.NEXT_PUBLIC_DEMO_LETTERS;
      expect(demoLetters(0)).toEqual([]);
      expect(demoLetters(fixtureLetters.length)).toHaveLength(fixtureLetters.length);
      process.env.NEXT_PUBLIC_DEMO_LETTERS = "2";
      expect(demoLetters(0)).toEqual(fixtureLetters.slice(0, 2));
      process.env.NEXT_PUBLIC_DEMO_LETTERS = "nonsense";
      expect(demoLetters(6)).toEqual([]);
    } finally {
      if (old === undefined) delete process.env.NEXT_PUBLIC_DEMO_LETTERS;
      else process.env.NEXT_PUBLIC_DEMO_LETTERS = old;
    }
  });
});
