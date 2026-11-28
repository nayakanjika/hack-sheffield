import { describe, expect, it } from "vitest";
import { keyToScrambles, scramblesToKey } from "./scrambles";
import { createLocalSolver } from "./solver";

const solver = createLocalSolver();

describe("scrambles", () => {
  it("a box key survives the trip through two scrambles", async () => {
    for (let i = 0; i < 20; i++) {
      const key = crypto.getRandomValues(new Uint8Array(16));
      const pair = await keyToScrambles(key, solver);
      expect(pair.every((s) => s.split(" ").length <= 22)).toBe(true);
      expect(scramblesToKey(pair)).toEqual(key);
      // Extra spaces from copying by hand don't matter.
      expect(scramblesToKey([` ${pair[0].replace(/ /g, "  ")} `, pair[1]])).toEqual(key);
    }
  }, 60_000);

  it("rejects scrambles that aren't moves or aren't a key", () => {
    expect(() => scramblesToKey(["R U X", "F"])).toThrow(/unknown move/);
    expect(() => scramblesToKey(["R u", "F"])).toThrow(/unknown move/);
    // Some valid scrambles land above 2^64 - 1 and can't be a key half.
    const bad = ["R", "U", "F", "D", "L", "B", "R U", "F D"].find((s) => {
      try {
        scramblesToKey([s, ""]);
        return false;
      } catch {
        return true;
      }
    });
    expect(bad).toBeDefined();
  });
});
