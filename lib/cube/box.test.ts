import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openCubeLog } from "../db";
import { fixtureLetters } from "../fixtures";
import { CorruptCubeError, createBox, WrongKeyError } from "./box";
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
