import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import type { Role, TreeNode } from "./types";
import { theme } from "./theme";

// Modular shelving: every bay is the same size, so the warehouse can grow one bay at a time.
export const MAX_STACK = theme.maxStack;
export const PER_LEVEL = theme.perLevel;
export const PITCH = 3;
export const CUBE = 2.6;
export const BAY_W = PER_LEVEL * PITCH + 0.6;
export const BAY_D = PITCH + 0.9;
export const LEVEL_H = 3.4;
export const SHELF_BASE = 0.7;
export const BAY_CAP = PER_LEVEL * MAX_STACK;
export const FRAME_H = SHELF_BASE + MAX_STACK * LEVEL_H + 1.4;
export const EDGE = 3;
const AISLE = 3.6;
const MARGIN = 2;
const GAP = 1.2;
const MIN_SIDE = 30;

export interface Bay { x: number; z: number; rightPost: boolean }
export interface Section {
  id: number; name: string; colourIndex: number; totalCubes: number;
  x0: number; x1: number; z0: number; z1: number; bays: Bay[];
}
export interface CubeSlot {
  position: number; nodeId: number; sectionId: number; role: Role;
  size: number; x: number; y: number; z: number;
}
export interface WarehouseLayout { sections: Section[]; cubes: CubeSlot[]; floor: number }

interface Group { id: number; name: string; colourIndex: number; files: TreeNode[]; total: number; bays: number }
interface Leaf { id: number; value: number; children?: Leaf[] }

function filesIn(node: TreeNode): TreeNode[] {
  return node.kind === "file" ? [node] : node.children.flatMap(filesIn);
}

// One section per top-level folder (letters in subfolders count towards it). Empty folders are skipped.
function groupsOf(tree: TreeNode): Group[] {
  const groups: Group[] = [];
  const add = (id: number, name: string, colourIndex: number, files: TreeNode[]) => {
    const withCubes = files.filter((f) => f.cubes.length > 0);
    const total = withCubes.reduce((sum, f) => sum + f.cubes.length, 0);
    if (total > 0) groups.push({ id, name, colourIndex, files: withCubes, total, bays: Math.ceil(total / BAY_CAP) });
  };
  const folders = tree.children.filter((c) => c.kind === "folder");
  folders.forEach((folder, i) => add(folder.id, folder.name, i, filesIn(folder)));
  const loose = tree.children.filter((c) => c.kind === "file");
  if (loose.length) add(tree.id, tree.name, folders.length, loose);
  return groups;
}

// The smallest near-square footprint that holds this many bays.
function minFootprint(bays: number) {
  let best = { area: Infinity, score: Infinity };
  for (let cols = 1; cols <= bays; cols++) {
    const rows = Math.ceil(bays / cols);
    const w = cols * BAY_W + 2 * MARGIN + GAP;
    const d = rows * BAY_D + (rows - 1) * AISLE + 2 * MARGIN + GAP;
    const score = Math.max(w / d, d / w);
    if (score < best.score) best = { area: w * d, score };
  }
  return best.area;
}

// The widest grid of bays that fits inside a section's rectangle, or null if it doesn't fit.
function gridFor(bays: number, w: number, d: number) {
  const innerW = w - GAP - 2 * MARGIN;
  const innerD = d - GAP - 2 * MARGIN;
  if (innerW < BAY_W) return null;
  for (let cols = Math.min(bays, Math.floor(innerW / BAY_W)); cols >= 1; cols--) {
    const rows = Math.ceil(bays / cols);
    if (rows * BAY_D + (rows - 1) * AISLE <= innerD) return { cols: Math.ceil(bays / rows), rows };
  }
  return null;
}

function squarify(groups: Group[], side: number) {
  const data: Leaf = { id: -1, value: 0, children: groups.map((g) => ({ id: g.id, value: minFootprint(g.bays) })) };
  const root = hierarchy<Leaf>(data, (d) => d.children)
    .sum((d) => (d.children ? 0 : d.value))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  return treemap<Leaf>().tile(treemapSquarify.ratio(1)).size([side, side]).round(false)(root).leaves();
}

export function computeLayout(tree: TreeNode): WarehouseLayout {
  const groups = groupsOf(tree);
  if (!groups.length) return { sections: [], cubes: [], floor: MIN_SIDE + 2 * EDGE };
  const byId = new Map(groups.map((g) => [g.id, g]));

  // Pack like WizTree; if any section can't fit its shelves, grow the floor a little and try again.
  let side = Math.max(MIN_SIDE, Math.sqrt(groups.reduce((sum, g) => sum + minFootprint(g.bays), 0)));
  let leaves = squarify(groups, side);
  let grids = leaves.map((l) => gridFor(byId.get(l.data.id)!.bays, l.x1 - l.x0, l.y1 - l.y0));
  for (let tries = 0; tries < 80 && grids.some((g) => !g); tries++) {
    side *= 1.03;
    leaves = squarify(groups, side);
    grids = leaves.map((l) => gridFor(byId.get(l.data.id)!.bays, l.x1 - l.x0, l.y1 - l.y0));
  }

  const o = -side / 2;
  const sections: Section[] = [];
  const cubes: CubeSlot[] = [];
  leaves.forEach((leaf, li) => {
    const g = byId.get(leaf.data.id)!;
    const grid = grids[li] ?? { cols: 1, rows: g.bays };
    const x0 = o + leaf.x0 + GAP / 2;
    const z0 = o + leaf.y0 + GAP / 2;
    const w = leaf.x1 - leaf.x0 - GAP;
    const d = leaf.y1 - leaf.y0 - GAP;
    const gx = x0 + (w - grid.cols * BAY_W) / 2;
    const gz = z0 + (d - (grid.rows * BAY_D + (grid.rows - 1) * AISLE)) / 2;

    const bays: Bay[] = [];
    for (let b = 0; b < g.bays; b++) {
      const col = b % grid.cols;
      const row = Math.floor(b / grid.cols);
      bays.push({
        x: gx + col * BAY_W + BAY_W / 2,
        z: gz + row * (BAY_D + AISLE) + BAY_D / 2,
        rightPost: col === grid.cols - 1 || b === g.bays - 1,
      });
    }

    let k = 0;
    for (const file of g.files) {
      for (const cube of file.cubes) {
        const bay = bays[Math.floor(k / BAY_CAP)];
        const slot = k % BAY_CAP;
        const level = Math.floor(slot / PER_LEVEL);
        const i = slot % PER_LEVEL;
        cubes.push({
          position: cube.position,
          nodeId: file.id,
          sectionId: g.id,
          role: cube.role,
          size: CUBE,
          x: bay.x + (i - (PER_LEVEL - 1) / 2) * PITCH,
          y: SHELF_BASE + level * LEVEL_H + 0.06 + CUBE / 2,
          z: bay.z,
        });
        k++;
      }
    }

    sections.push({ id: g.id, name: g.name, colourIndex: g.colourIndex, totalCubes: g.total, x0, x1: x0 + w, z0, z1: z0 + d, bays });
  });

  return { sections, cubes, floor: side + 2 * EDGE };
}