import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from "d3-hierarchy";
import type { Role, TreeNode } from "./types";

export const FLOOR_W = 110;
export const FLOOR_D = 74;
export const CUBE = 2.1;
export const PITCH = 2.6;
export const PALLET_H = 0.6;
export const ZONE_TOP = 0.2;
const FILL = 0.8; // each cube takes 80% of its grid square, leaving a small gap

interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Zone extends Rect { id: number; name: string; depth: number; colourIndex: number; totalCubes: number }
export interface Pallet extends Rect { id: number; name: string }
export interface CubeSlot { position: number; nodeId: number; role: Role; size: number; x: number; y: number; z: number }
export interface WarehouseLayout { zones: Zone[]; pallets: Pallet[]; cubes: CubeSlot[] }

// The widest spacing that still fits `count` cubes in one layer on a width x depth pallet.
function bestSpacing(width: number, depth: number, count: number) {
  let best = 0;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    best = Math.max(best, Math.min(width / cols, depth / rows));
  }
  return best;
}

function median(values: number[]) {
  if (!values.length) return PITCH;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function computeLayout(tree: TreeNode): WarehouseLayout {
  const root = hierarchy(tree, (d) => d.children).sum((d) => (d.kind === "file" ? d.ownCubes : 0));
  const laid = treemap<TreeNode>()
    .size([FLOOR_W, FLOOR_D])
    .paddingOuter(2.5)
    .paddingTop(2.5)
    .paddingInner(2)
    .tile(treemapSquarify)(root);

  const toX = (v: number) => v - FLOOR_W / 2;
  const toZ = (v: number) => v - FLOOR_D / 2;
  const topLevel = laid.children ?? [];
  const zones: Zone[] = [];
  const pallets: Pallet[] = [];
  const cubes: CubeSlot[] = [];
  const filled: { node: HierarchyRectangularNode<TreeNode>; pallet: Pallet; spacing: number }[] = [];

  for (const node of laid.descendants()) {
    if (node.depth === 0 || !node.value) continue;
    const rect = { x0: toX(node.x0), z0: toZ(node.y0), x1: toX(node.x1), z1: toZ(node.y1) };

    if (node.data.kind === "folder") {
      const top = node.ancestors().find((a) => a.depth === 1)!;
      zones.push({ id: node.data.id, name: node.data.name, depth: node.depth, colourIndex: topLevel.indexOf(top), totalCubes: node.value ?? 0, ...rect });
      continue;
    }

    const inset = 0.4;
    const pallet: Pallet = { id: node.data.id, name: node.data.name, x0: rect.x0 + inset, z0: rect.z0 + inset, x1: rect.x1 - inset, z1: rect.z1 - inset };
    pallets.push(pallet);

    const count = node.data.cubes.length;
    if (count) filled.push({ node, pallet, spacing: bestSpacing(pallet.x1 - pallet.x0, pallet.z1 - pallet.z0, count) });
  }

  // One shared spacing so cubes match across the warehouse; a tight pallet goes a little smaller.
  const shared = median(filled.map((f) => f.spacing));

  for (const { node, pallet, spacing } of filled) {
    const s = Math.min(shared, spacing);
    const size = s * FILL;
    const width = pallet.x1 - pallet.x0;
    const depth = pallet.z1 - pallet.z0;
    const count = node.data.cubes.length;

    const maxCols = Math.max(1, Math.min(count, Math.floor(width / s + 1e-6)));
    const fitRows = Math.max(1, Math.floor(depth / s + 1e-6));
    const minCols = Math.max(1, Math.ceil(count / fitRows));
    const ideal = Math.round(Math.sqrt((count * width) / depth));
    const cols = Math.min(maxCols, Math.max(minCols, ideal));
    const rows = Math.ceil(count / cols);
    const cx = (pallet.x0 + pallet.x1) / 2;
    const cz = (pallet.z0 + pallet.z1) / 2;

    node.data.cubes.forEach((cube, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = row === rows - 1 ? count - row * cols : cols;
      cubes.push({
        position: cube.position,
        nodeId: node.data.id,
        role: cube.role,
        size,
        x: cx + (col - (inRow - 1) / 2) * s,
        y: ZONE_TOP + PALLET_H + size / 2,
        z: cz + (row - (rows - 1) / 2) * s,
      });
    });
  }

  return { zones, pallets, cubes };
}