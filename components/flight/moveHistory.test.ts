import { describe, expect, it } from "vitest";
import { historySummary, moveHistory } from "./moveHistory";

describe("moveHistory", () => {
  it("numbers each log entry and counts its moves", () => {
    const h = moveHistory(["R U2 F'", "D L2"]);
    expect(h.lines).toEqual([
      { n: 1, moves: "R U2 F'", count: 3 },
      { n: 2, moves: "D L2", count: 2 },
    ]);
    expect(h).toMatchObject({ hidden: 0, total: 5, changes: 2 });
  });

  it("treats a solved cube (no moves) as zero", () => {
    const h = moveHistory([""]);
    expect(h.lines).toEqual([{ n: 1, moves: "", count: 0 }]);
    expect(h.total).toBe(0);
  });

  it("keeps the first entry and the latest ones when the history is long", () => {
    const entries = Array.from({ length: 12 }, (_, i) => `R${i % 2 ? "2" : ""}`);
    const h = moveHistory(entries, 5);
    expect(h.lines.map((l) => l.n)).toEqual([1, 9, 10, 11, 12]);
    expect(h.hidden).toBe(7);
    expect(h.total).toBe(12);
    expect(h.changes).toBe(12);
  });

  it("copes with extra spaces", () => {
    expect(moveHistory(["  R   U2  "]).lines[0]).toEqual({ n: 1, moves: "R   U2", count: 2 });
  });
});

describe("historySummary", () => {
  it("reads naturally", () => {
    expect(historySummary(moveHistory(["R"]))).toBe("1 move in 1 change");
    expect(historySummary(moveHistory(["R U", "F", "B2 D"]))).toBe("5 moves over 3 changes");
    expect(historySummary(moveHistory([""]))).toBe("0 moves in 1 change");
  });
});
