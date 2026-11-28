import * as THREE from "three";

export type Sticker = "U" | "D" | "F" | "B" | "R" | "L";

export const STICKER_COLOURS: Record<Sticker, string> = {
  U: "#F1EFE8", D: "#EF9F27", F: "#1D9E75", B: "#185FA5", R: "#D85A30", L: "#534AB7",
};

interface Cubie {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  stickers: (Sticker | null)[];
}

const DIRS = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
];
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const MOVES: Record<string, ["x" | "y" | "z", number, number]> = {
  U: ["y", 1, -1], D: ["y", -1, 1], R: ["x", 1, -1], L: ["x", -1, 1], F: ["z", 1, -1], B: ["z", -1, 1],
};

export function solvedCube(): Cubie[] {
  const cubies: Cubie[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        cubies.push({
          p: new THREE.Vector3(x, y, z),
          q: new THREE.Quaternion(),
          stickers: [x === 1 ? "R" : null, x === -1 ? "L" : null, y === 1 ? "U" : null, y === -1 ? "D" : null, z === 1 ? "F" : null, z === -1 ? "B" : null],
        });
      }
  return cubies;
}

function snap(q: THREE.Quaternion) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const e = m.elements;
  for (let i = 0; i < 16; i++) e[i] = Math.round(e[i]);
  q.setFromRotationMatrix(m);
}

export function applyMoves(cube: Cubie[], moves: string) {
  for (const move of moves.trim().split(/\s+/)) {
    const def = MOVES[move[0]];
    if (!def) continue;
    const [axis, layer, sign] = def;
    const turns = move.includes("2") ? 2 : 1;
    const angle = sign * (Math.PI / 2) * turns * (move.includes("'") ? -1 : 1);
    const rotation = new THREE.Quaternion().setFromAxisAngle(AXES[axis], angle);
    for (const c of cube) {
      if (Math.round(c.p[axis]) !== layer) continue;
      c.p.applyQuaternion(rotation).round();
      c.q.premultiply(rotation);
      snap(c.q);
    }
  }
  return cube;
}

function cellOf(face: number, p: THREE.Vector3): [number, number] {
  const { x, y, z } = p;
  const cells: [number, number][] = [[1 - z, 1 - y], [z + 1, 1 - y], [x + 1, z + 1], [x + 1, 1 - z], [x + 1, 1 - y], [1 - x, 1 - y]];
  return cells[face];
}

export function faceTextures(cube: Cubie[]): THREE.CanvasTexture[] {
  return DIRS.map((normal, face) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#2C2C2A";
    g.fillRect(0, 0, 48, 48);
    for (const c of cube) {
      if (Math.round(c.p.dot(normal)) !== 1) continue;
      c.stickers.forEach((sticker, i) => {
        if (!sticker) return;
        const facing = DIRS[i].clone().applyQuaternion(c.q).round();
        if (!facing.equals(normal)) return;
        const [col, row] = cellOf(face, c.p);
        g.fillStyle = STICKER_COLOURS[sticker];
        g.fillRect(col * 16 + 1.5, row * 16 + 1.5, 13, 13);
      });
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
}