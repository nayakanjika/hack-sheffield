// The real lib/cube entry point, exactly as the UI calls it (in Node: fake IndexedDB, in-process solver,
// no localStorage, so the key lives only for this process).
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { fixtureLetters } from "../fixtures";
import { seedCubeCount } from "./box";
import * as cube from "./index";
import type { TreeNode } from "./types";

const files = (n: TreeNode): TreeNode[] => (n.kind === "file" ? [n] : n.children.flatMap(files));

describe("lib/cube (real entry point)", () => {
  it("fileLetter files a letter that loadTree then returns, and applyChange moves it", async () => {
    const root = await cube.loadTree();
    const [money, housing] = root.children;
    const record = fixtureLetters[0];

    const { nodeId, entries } = await cube.fileLetter(record, money.id);
    expect(entries.length).toBeGreaterThan(3);
    expect(entries.every((e) => !e.synced)).toBe(true);

    let tree = await cube.loadTree();
    const filed = tree.children[0].children.find((c) => c.id === nodeId)!;
    expect(filed.record).toEqual(record);
    expect(filed.name).toBe(record.sender);

    const moved = await cube.applyChange(nodeId, { type: "move", parentId: housing.id });
    expect(moved.entries.map((e) => e.position)).toEqual([nodeId]);
    tree = await cube.loadTree();
    expect(tree.children[1].children.map((c) => c.id)).toContain(nodeId);
    expect((await cube.getLog()).length).toBe((await cube.getLog(0)).length);
  }, 120_000);
  it("startDemo replaces the box with a fresh one holding the first N example letters", async () => {
    await cube.loadTree(); // an existing box with work in it (from the test above)
    const tree = await cube.startDemo(2);
    expect(files(tree).map((f) => f.record)).toEqual(fixtureLetters.slice(0, 2));
    const log = await cube.getLog();
    expect(log.length).toBe(seedCubeCount(fixtureLetters.slice(0, 2)));
    expect(log.every((e) => !e.synced)).toBe(true);
    expect(files(await cube.loadTree()).length).toBe(2); // and later calls see the new box
  }, 120_000);
});
