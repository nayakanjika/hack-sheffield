// Needs the solver (~1-2 s to initialise, ~50 ms per solve).
// Default: 300 random values. CUBE_FULL=1 runs all 10,000 (~8 minutes).
import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { bytesToU64, encodeU64, U64_MAX, u64ToBytes } from "./codec";
import { applyMoves, bytesToMoves, invert, isSolved, movesForChange, movesToBytes, multiply } from "./moves";
import { createLocalSolver } from "./solver";

const COUNT = process.env.CUBE_FULL ? 10_000 : 300;
const solver = createLocalSolver();

function randomBytes(): Uint8Array {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return bytes;
}

describe("moves (pure)", () => {
  it("invert and multiply agree with cubejs", () => {
    const a = Cube.random().toJSON();
    expect(isSolved(multiply(a, invert(a)))).toBe(true);
    expect(isSolved(multiply(invert(a), a))).toBe(true);
    const alg = "R U F' D2 L B'";
    expect(invert(applyMoves([alg]))).toEqual(applyMoves([Cube.inverse(alg)]));
  });

  it("replays several log entries in order", () => {
    expect(applyMoves(["R U", "U' R'"])).toEqual(new Cube().toJSON());
    expect(applyMoves(["R", "U"])).toEqual(applyMoves(["R U"]));
  });
});

describe("moves (solver)", () => {
  it("solved cube (value 0) needs no moves", async () => {
    expect(await bytesToMoves(new Uint8Array(8), solver)).toBe("");
    expect(movesToBytes([""])).toEqual(new Uint8Array(8));
  });

  it(`round-trips 2^64 - 1 and ${COUNT} random values through moves`, async () => {
    const values = [u64ToBytes(U64_MAX), u64ToBytes(BigInt(1))];
    for (let i = 0; i < COUNT; i++) values.push(randomBytes());
    let maxMoves = 0;
    for (const bytes of values) {
      const moves = await bytesToMoves(bytes, solver);
      maxMoves = Math.max(maxMoves, moves.split(" ").length);
      expect(movesToBytes([moves])).toEqual(bytes);
    }
    const { calls, totalMs, maxMs, initMs } = solver.stats;
    console.log(
      `solver: init ${initMs?.toFixed(0)} ms, ${calls} calls, avg ${(totalMs / calls).toFixed(1)} ms, max ${maxMs.toFixed(0)} ms, longest ${maxMoves} moves`,
    );
    expect(maxMoves).toBeLessThanOrEqual(22);
  }, 900_000);

  it("changes an existing cube from A to B with appended moves only", async () => {
    for (let i = 0; i < 20; i++) {
      const a = randomBytes();
      const b = randomBytes();
      const first = await bytesToMoves(a, solver);
      const change = await movesForChange(encodeU64(bytesToU64(a)), encodeU64(bytesToU64(b)), solver);
      expect(movesToBytes([first])).toEqual(a);
      expect(movesToBytes([first, change])).toEqual(b);
    }
  }, 120_000);
});
