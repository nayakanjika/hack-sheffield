// Box key <-> two scrambles. The 16-byte key is two u64s; each becomes one cube state, and its
// scramble is the move sequence that takes a solved cube there (at most 22 moves).
import { bytesToU64, decodeU64, encodeU64, u64ToBytes } from "./codec";
import { BOX_KEY_BYTES } from "./keys";
import { applyMoves, movesForTarget, type Solver } from "./moves";

export async function keyToScrambles(key: Uint8Array, solver: Solver): Promise<[string, string]> {
  if (key.length !== BOX_KEY_BYTES) throw new Error(`Box key must be ${BOX_KEY_BYTES} bytes`);
  const half = (i: number) => movesForTarget(encodeU64(bytesToU64(key.slice(i * 8, i * 8 + 8))), solver);
  return [await half(0), await half(1)];
}

/** Throws if a scramble isn't valid moves or lands outside the key space. */
export function scramblesToKey(scrambles: [string, string]): Uint8Array {
  const key = new Uint8Array(BOX_KEY_BYTES);
  scrambles.forEach((s, i) => {
    const moves = s.trim().replace(/\s+/g, " ");
    if (!/^([UDFRLB][2']?( |$))*$/.test(moves)) throw new Error(`Scramble ${i + 1} has an unknown move`);
    key.set(u64ToBytes(decodeU64(applyMoves([moves]))), i * 8);
  });
  return key;
}
