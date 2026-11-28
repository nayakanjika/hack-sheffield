import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { bytesToU64, decodeU64, encodeU64, U64_MAX, u64ToBytes } from "./codec";

function randomU64(): bigint {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return bytesToU64(bytes);
}

describe("codec", () => {
  it("0 is the solved cube", () => {
    expect(encodeU64(BigInt(0))).toEqual(new Cube().toJSON());
    expect(decodeU64(new Cube().toJSON())).toBe(BigInt(0));
  });

  it("round-trips 0, 2^64 - 1 and 10,000 random values", () => {
    const values = [BigInt(0), BigInt(1), U64_MAX, U64_MAX - BigInt(1)];
    for (let i = 0; i < 10_000; i++) values.push(randomU64());
    for (const v of values) {
      const state = encodeU64(v);
      expect(new Cube(state).asString()).toHaveLength(54); // cubejs accepts it
      expect(decodeU64(state)).toBe(v);
    }
  });

  it("produces states cubejs can reach (facelets survive fromString)", () => {
    for (let i = 0; i < 500; i++) {
      const state = encodeU64(randomU64());
      const facelets = new Cube(state).asString();
      expect(Cube.fromString(facelets).asString()).toBe(facelets);
    }
  });

  it("rejects values outside 64 bits", () => {
    expect(() => encodeU64(U64_MAX + BigInt(1))).toThrow();
    expect(() => encodeU64(BigInt(-1))).toThrow();
  });

  it("rejects impossible states", () => {
    const twisted = encodeU64(BigInt(0));
    twisted.co[0] = 1;
    expect(() => decodeU64(twisted)).toThrow();
    const swapped = encodeU64(BigInt(0));
    [swapped.ep[0], swapped.ep[1]] = [swapped.ep[1], swapped.ep[0]];
    expect(() => decodeU64(swapped)).toThrow();
  });

  it("rejects reachable states above 2^64 - 1", () => {
    // Largest edge permutation: rank 12! - 1 -> index far above any u64.
    const state = new Cube().toJSON();
    state.ep = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]; // 66 inversions: even, like the solved corners
    expect(() => decodeU64(state)).toThrow(/above/);
  });

  it("bytes <-> u64 is big-endian", () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(bytesToU64(bytes)).toBe(BigInt("0x0102030405060708"));
    expect(u64ToBytes(BigInt("0x0102030405060708"))).toEqual(bytes);
  });
});
