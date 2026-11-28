// A small Rubik's cube model: 26 blocks, each with a position (-1, 0 or 1 on each axis) and a rotation.
// Stickers are glued to their block, so turning a layer carries its stickers round with it.

import * as THREE from "three";

export type Sticker = "U" | "D" | "F" | "B" | "R" | "L";

export const STICKER_COLOURS: Record<Sticker, string> = {
  U: "#F1EFE8",
  D: "#EF9F27",
  F: "#1D9E75",
  B: "#185FA5",
  R: "#D85A30",
  L: "#534AB7",
};

const FACES_BY_NORMAL: { normal: [number, number, number]; face: Sticker }[] = [
  { normal: [0, 1, 0], face: "U" },
  { normal: [0, -1, 0], face: "D" },
  { normal: [1, 0, 0], face: "R" },
  { normal: [-1, 0, 0], face: "L" },
  { normal: [0, 0, 1], face: "F" },
  { normal: [0, 0, -1], face: "B" },
];

export interface StickerInfo {
  index: number;
  colour: string;
  local: THREE.Matrix4;
}

export interface Block {
  home: [number, number, number];
  stickers: StickerInfo[];
}

const STICKER_OUT = 0.48;
const FORWARD = new THREE.Vector3(0, 0, 1);

function buildBlocks(): Block[] {
  const blocks: Block[] = [];
  let index = 0;
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        const home: [number, number, number] = [x, y, z];
        const stickers: StickerInfo[] = [];
        for (const { normal, face } of FACES_BY_NORMAL) {
          const axis = normal.findIndex((v) => v !== 0);
          if (home[axis] !== normal[axis]) continue;
          const n = new THREE.Vector3(...normal);
          const local = new THREE.Matrix4().compose(
            n.clone().multiplyScalar(STICKER_OUT),
            new THREE.Quaternion().setFromUnitVectors(FORWARD, n),
            new THREE.Vector3(1, 1, 1),
          );
          stickers.push({ index: index++, colour: STICKER_COLOURS[face], local });
        }
        blocks.push({ home, stickers });
      }
    }
  }
  return blocks;
}

export const CUBIES = buildBlocks();
export const STICKERS_PER_CUBE = CUBIES.reduce((total, b) => total + b.stickers.length, 0);

export interface CubeState {
  pos: Int8Array;
  quat: THREE.Quaternion[];
}

export function solvedState(): CubeState {
  const pos = new Int8Array(CUBIES.length * 3);
  CUBIES.forEach((b, i) => pos.set(b.home, i * 3));
  return { pos, quat: CUBIES.map(() => new THREE.Quaternion()) };
}

export const splitMoves = (moves: string) => moves.trim().split(/\s+/).filter(Boolean);

export interface Turn {
  axis: 0 | 1 | 2;
  layer: -1 | 1;
  quarters: number;
}

const FACES: Record<string, { axis: 0 | 1 | 2; layer: -1 | 1; dir: number }> = {
  U: { axis: 1, layer: 1, dir: -1 },
  D: { axis: 1, layer: -1, dir: 1 },
  R: { axis: 0, layer: 1, dir: -1 },
  L: { axis: 0, layer: -1, dir: 1 },
  F: { axis: 2, layer: 1, dir: -1 },
  B: { axis: 2, layer: -1, dir: 1 },
};

const parsed = new Map<string, Turn | null>();

export function parseMove(move: string): Turn | null {
  const cached = parsed.get(move);
  if (cached !== undefined) return cached;
  const face = FACES[move[0]];
  let turn: Turn | null = null;
  if (face) {
    const amount = move.includes("2") ? 2 : 1;
    const sign = move.includes("'") ? -1 : 1;
    turn = { axis: face.axis, layer: face.layer, quarters: face.dir * sign * amount };
  }
  parsed.set(move, turn);
  return turn;
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const turnQuat = new THREE.Quaternion();

function rotateQuarter(pos: Int8Array, o: number, axis: number) {
  const x = pos[o];
  const y = pos[o + 1];
  const z = pos[o + 2];
  if (axis === 0) {
    pos[o + 1] = -z;
    pos[o + 2] = y;
  } else if (axis === 1) {
    pos[o] = z;
    pos[o + 2] = -x;
  } else {
    pos[o] = -y;
    pos[o + 1] = x;
  }
}

export function applyMove(state: CubeState, move: string) {
  const turn = parseMove(move);
  if (!turn) return;
  const quarters = ((turn.quarters % 4) + 4) % 4;
  if (quarters === 0) return;
  turnQuat.setFromAxisAngle(AXES[turn.axis], (turn.quarters * Math.PI) / 2);
  const { pos, quat } = state;
  for (let b = 0; b < quat.length; b++) {
    const o = b * 3;
    if (pos[o + turn.axis] !== turn.layer) continue;
    for (let r = 0; r < quarters; r++) rotateQuarter(pos, o, turn.axis);
    quat[b].premultiply(turnQuat).normalize();
  }
}