import { describe, expect, it } from "vitest";
import { fixtureLetters } from "../fixtures";
import * as fake from "./fake";
import type { Entry, TreeNode } from "./types";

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

describe("fake cube database", () => {
  it("seeds the five folders and the fixture letters", async () => {
    const root = await fake.loadTree();
    expect(root.id).toBe(0);
    expect(root.children.map((c) => c.name)).toEqual(["Money", "Housing", "Health", "Legal", "Other"]);
    const files = root.children.flatMap((c) => c.children);
    expect(files).toHaveLength(fixtureLetters.length);
    expect(files.every((f) => f.kind === "file" && f.record && f.status)).toBe(true);
    checkSizes(root);
  });

  it("files, moves (header only), changes status and deletes", async () => {
    const seen: Entry[][] = [];
    const off = fake.onEntries((e) => seen.push(e));
    const root = await fake.loadTree();
    const [money, housing] = root.children;

    const { nodeId, entries } = await fake.fileLetter(fixtureLetters[0], money.id);
    expect(entries.every((e) => !e.synced)).toBe(true);
    expect(seen.at(-1)).toEqual(entries);

    const moved = await fake.applyChange(nodeId, { type: "move", parentId: housing.id });
    expect(moved.entries.map((e) => e.position)).toEqual([nodeId]);

    await fake.applyChange(nodeId, { type: "todo", index: 0, done: true });
    let tree = await fake.loadTree();
    const node = find(tree, nodeId)!;
    expect(node.parentId).toBe(housing.id);
    expect(node.status?.todosDone[0]).toBe(true);
    checkSizes(tree);

    const { signature, signatures, queued } = await fake.flushSync();
    expect(signatures.at(-1)).toBe(signature);
    expect(queued).toBe(false);
    expect(signature).toBeTruthy();
    expect((await fake.syncStatus()).unsyncedCount).toBe(0);

    await fake.applyChange(nodeId, { type: "delete" });
    tree = await fake.loadTree();
    expect(find(tree, nodeId)).toBeUndefined();
    off();
  });

  it("decodeCube replays real moves", async () => {
    const d = await fake.decodeCube(0);
    expect(d).toMatchObject({ role: "header", nodeId: 0 });
    expect(d.bytesHex).toMatch(/^[0-9a-f]{16}$/);
    expect((await fake.cubeMoves(0)).length).toBeGreaterThan(0);
  });
});
