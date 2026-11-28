// u64 <-> cube state, by mixed radix:
//   value = eoBits + 2^11 * (coDigits + 3^7 * (cpRank + 8! * epIndex))
// epIndex < 12!/2. The edge permutation is unranked from 2 * epIndex; if its
// parity differs from the corners', the last two edges are swapped (rank + 1),
// so decoding uses floor(rank / 2).
import type { CubeState } from "./types";

const ZERO = BigInt(0);
const ONE = BigInt(1);
export const U64_MAX = (ONE << BigInt(64)) - ONE;

const EO_RADIX = 2 ** 11;
const CO_RADIX = 3 ** 7;
const CP_RADIX = 40320; // 8!
const EP_RADIX = 239500800; // 12! / 2

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];

function unrank(rank: number, n: number): number[] {
  const items = Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const digit = Math.floor(rank / f);
    rank %= f;
    out.push(items.splice(digit, 1)[0]);
  }
  return out;
}

function rank(perm: number[]): number {
  const items = Array.from({ length: perm.length }, (_, i) => i);
  let r = 0;
  for (let i = 0; i < perm.length; i++) {
    const digit = items.indexOf(perm[i]);
    r += digit * FACT[perm.length - 1 - i];
    items.splice(digit, 1);
  }
  return r;
}

function parity(perm: number[]): number {
  let inversions = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) if (perm[i] > perm[j]) inversions++;
  }
  return inversions % 2;
}

function isPermutation(perm: number[], n: number): boolean {
  return perm.length === n && new Set(perm).size === n && perm.every((x) => Number.isInteger(x) && x >= 0 && x < n);
}

export function encodeU64(value: bigint): CubeState {
  if (value < ZERO || value > U64_MAX) throw new RangeError("Value must fit in 64 bits");

  const eoBits = Number(value % BigInt(EO_RADIX));
  value /= BigInt(EO_RADIX);
  let coDigits = Number(value % BigInt(CO_RADIX));
  value /= BigInt(CO_RADIX);
  const cpRank = Number(value % BigInt(CP_RADIX));
  const epIndex = Number(value / BigInt(CP_RADIX)); // < 12!/2 for any u64

  const eo: number[] = [];
  for (let i = 0; i < 11; i++) eo.push((eoBits >> i) & 1);
  eo.push(eo.reduce((a, b) => a + b, 0) % 2);

  const co: number[] = [];
  for (let i = 0; i < 7; i++) {
    co.push(coDigits % 3);
    coDigits = Math.floor(coDigits / 3);
  }
  co.push((3 - (co.reduce((a, b) => a + b, 0) % 3)) % 3);

  const cp = unrank(cpRank, 8);
  const ep = unrank(2 * epIndex, 12);
  if (parity(ep) !== parity(cp)) [ep[10], ep[11]] = [ep[11], ep[10]];

  return { center: [0, 1, 2, 3, 4, 5], cp, co, ep, eo };
}

/** Throws if the state isn't a reachable cube with fixed centres, or encodes a value above 2^64 - 1. */
export function decodeU64(state: CubeState): bigint {
  const { center, cp, co, ep, eo } = state;
  if (!center.every((c, i) => c === i) || center.length !== 6) throw new Error("Cube centres must be fixed");
  if (!isPermutation(cp, 8) || !isPermutation(ep, 12)) throw new Error("Not a valid cube permutation");
  if (co.length !== 8 || co.some((x) => x !== 0 && x !== 1 && x !== 2)) throw new Error("Bad corner twists");
  if (eo.length !== 12 || eo.some((x) => x !== 0 && x !== 1)) throw new Error("Bad edge flips");
  if (co.reduce((a, b) => a + b, 0) % 3 !== 0) throw new Error("Corner twists don't sum to 0 mod 3");
  if (eo.reduce((a, b) => a + b, 0) % 2 !== 0) throw new Error("Edge flips don't sum to 0 mod 2");
  if (parity(cp) !== parity(ep)) throw new Error("Corner and edge parity differ");

  let eoBits = 0;
  for (let i = 0; i < 11; i++) eoBits |= eo[i] << i;
  let coDigits = 0;
  for (let i = 6; i >= 0; i--) coDigits = coDigits * 3 + co[i];
  const cpRank = rank(cp);
  const epIndex = Math.floor(rank(ep) / 2);
  if (epIndex >= EP_RADIX) throw new Error("Edge index out of range");

  const value =
    BigInt(eoBits) +
    BigInt(EO_RADIX) * (BigInt(coDigits) + BigInt(CO_RADIX) * (BigInt(cpRank) + BigInt(CP_RADIX) * BigInt(epIndex)));
  if (value > U64_MAX) throw new Error("Cube holds a value above 2^64 - 1");
  return value;
}

/** 8 bytes, big-endian. */
export function bytesToU64(bytes: Uint8Array): bigint {
  if (bytes.length !== 8) throw new RangeError("Expected 8 bytes");
  let value = ZERO;
  for (const b of bytes) value = (value << BigInt(8)) | BigInt(b);
  return value;
}

export function u64ToBytes(value: bigint): Uint8Array {
  if (value < ZERO || value > U64_MAX) throw new RangeError("Value must fit in 64 bits");
  const bytes = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    bytes[i] = Number(value & BigInt(0xff));
    value >>= BigInt(8);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
