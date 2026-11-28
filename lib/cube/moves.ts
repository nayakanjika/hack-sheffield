// Cube states <-> move strings. Pure: never initialises the solver itself.
import Cube from "cubejs";
import { bytesToU64, decodeU64, encodeU64, u64ToBytes } from "./codec";
import type { CubeState } from "./types";

/** Anything that solves a cube state: the worker in the browser, cubejs directly in Node. */
export interface Solver {
  solve(state: CubeState): Promise<string>;
}

export const SOLVED: CubeState = new Cube().toJSON();

function copy(cube: Cube): CubeState {
  const { center, cp, co, ep, eo } = cube.toJSON();
  return { center: [...center], cp: [...cp], co: [...co], ep: [...ep], eo: [...eo] };
}

/** Strict identity check (cubejs's isSolved also accepts whole-cube rotations). */
export function isSolved(state: CubeState): boolean {
  return (
    state.center.every((x, i) => x === i) &&
    state.cp.every((x, i) => x === i) &&
    state.ep.every((x, i) => x === i) &&
    state.co.every((x) => x === 0) &&
    state.eo.every((x) => x === 0)
  );
}

/** Replay moves in order, from `start` (default: solved). */
export function applyMoves(moves: string[], start: CubeState = SOLVED): CubeState {
  const cube = new Cube(start);
  for (const m of moves) if (m.trim()) cube.move(m);
  return copy(cube);
}

/** a · b: the state reached by doing a, then b. */
export function multiply(a: CubeState, b: CubeState): CubeState {
  return copy(new Cube(a).multiply(b));
}

export function invert(state: CubeState): CubeState {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let i = 0; i < 8; i++) cp[state.cp[i]] = i;
  for (let i = 0; i < 8; i++) co[i] = (3 - state.co[cp[i]]) % 3;
  for (let i = 0; i < 12; i++) ep[state.ep[i]] = i;
  for (let i = 0; i < 12; i++) eo[i] = state.eo[ep[i]];
  return { center: [0, 1, 2, 3, 4, 5], cp, co, ep, eo };
}

/** Moves that take a solved cube to `target`: inverse(solve(target)). */
export async function movesForTarget(target: CubeState, solver: Solver): Promise<string> {
  if (isSolved(target)) return "";
  return Cube.inverse((await solver.solve(target)).trim());
}

/** Moves M with from · M = to. */
export async function movesForChange(from: CubeState, to: CubeState, solver: Solver): Promise<string> {
  return movesForTarget(multiply(invert(from), to), solver);
}

/** 8 bytes -> moves for a new cube (applied to a solved cube). */
export async function bytesToMoves(bytes: Uint8Array, solver: Solver): Promise<string> {
  return movesForTarget(encodeU64(bytesToU64(bytes)), solver);
}

/** Every move ever applied to one cube, in order -> its 8 bytes. */
export function movesToBytes(moves: string[]): Uint8Array {
  return u64ToBytes(decodeU64(applyMoves(moves)));
}
