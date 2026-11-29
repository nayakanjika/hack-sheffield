// The home screen's adapter: real letters (cube database) -> Item, and changes back.
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { fixtureLetters } from "./fixtures";
import { filedLetters, letterToItem } from "./itemAdapter";
import { filterItems, getItems, updateItem } from "./items";
import { fileLetter, folderForDrawer, loadTree } from "./letters";
import type { TreeNode } from "./cube/types";
import type { LetterRecord } from "./types";

function folder(id: number, name: string, children: TreeNode[]): TreeNode {
  return { id, kind: "folder", name, parentId: 0, ownCubes: 0, totalCubes: 0, cubes: [], children };
}
function file(id: number, record: LetterRecord, todosDone: boolean[] = [], archived = false): TreeNode {
  return {
    id,
    kind: "file",
    name: record.sender,
    parentId: 0,
    ownCubes: 0,
    totalCubes: 0,
    cubes: [],
    record,
    status: { read: false, archived, todosDone },
    children: [],
  };
}

const [councilTax, rent, , parking, energy] = fixtureLetters; // money, housing, -, legal, money (no todos/deadline)

describe("itemAdapter (pure)", () => {
  const root = folder(0, "", [
    folder(1, "Money", [file(11, councilTax), file(12, rent) /* moved here from Housing */]),
    folder(2, "Legal", [file(21, parking, [true])]),
    folder(3, "Other", [file(31, energy)]),
  ]);
  const filed = filedLetters(root, "letters");
  const item = (r: LetterRecord) => letterToItem(filed.find((f) => f.record.id === r.id)!, undefined, "letters");

  it("maps a letter to an item the home grid can show", () => {
    const i = item(councilTax);
    expect(i).toMatchObject({
      id: councilTax.id,
      title: "Council tax reminder",
      category: "money",
      deadline: "2026-12-07",
      description: councilTax.summary,
      status: "todo",
      sharedWithCarer: false,
    });
    expect(i.summaryWords[0]).toBe("Riverside City Council");
  });

  it("uses the folder the letter is in now (letters can be moved), and maps Legal/Other to Admin", () => {
    expect(item(rent).category).toBe("money"); // record says housing, but it was moved to Money
    expect(item(parking).category).toBe("admin");
    expect(item(energy).category).toBe("admin");
  });

  it("is done when all its to-dos are ticked; no deadline becomes '' and sorts last", () => {
    expect(item(parking).status).toBe("done");
    expect(item(energy).deadline).toBe("");
    const sorted = filterItems([item(energy), item(councilTax)], "all");
    expect(sorted.map((i) => i.id)).toEqual([councilTax.id, energy.id]);
  });

  it("feedback mode files everything under Education", () => {
    expect(letterToItem(filed[0], undefined, "feedback").category).toBe("education");
  });
});

describe("getItems / updateItem (real cube database)", () => {
  it("shows filed letters, and Done ticks the letter's real to-dos (and back)", async () => {
    await fileLetter(councilTax, await folderForDrawer("money"));
    await fileLetter(energy, await folderForDrawer("money"));

    const items = await getItems();
    const tax = items.find((i) => i.id === councilTax.id)!;
    expect(tax).toMatchObject({ title: "Council tax reminder", category: "money", status: "todo" });
    expect(items.find((i) => i.id === energy.id)).toBeTruthy();

    const done = await updateItem(councilTax.id, { status: "done" });
    expect(done.status).toBe("done");
    const node = filedLetters(await loadTree(), "letters").find((f) => f.record.id === councilTax.id)!.node;
    expect(node.status?.todosDone).toEqual(councilTax.todos.map(() => true)); // stored in the cube log

    expect((await updateItem(councilTax.id, { status: "todo" })).status).toBe("todo");
  }, 120_000);

  it("rejects a letter that doesn't exist", async () => {
    await expect(updateItem("0000000000000000", { status: "done" })).rejects.toThrow();
  });
});
