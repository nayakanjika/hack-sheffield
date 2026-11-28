// The real lib/cube entry point, exactly as the UI calls it (in Node: fake IndexedDB, in-process solver,
// no localStorage, so the key lives only for this process).
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { fixtureLetters } from "../fixtures";
import * as cube from "./index";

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
});
