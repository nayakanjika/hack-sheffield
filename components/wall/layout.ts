import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import type { Role, TreeNode } from "./types";

export const FLOOR_W = 110;
export const FLOOR_D = 74;
export const CUBE = 2.1;
export const PITCH = 2.6;
export const PALLET_H = 0.6;
export const ZONE_TOP = 0.2;

interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Zone extends Rect { id: number; name: string; depth: number; colourIndex: number; totalCubes: number }
export interface Pallet extends Rect { id: number; name: string }
export interface CubeSlot { position: number; nodeId: number; role: Role; x: number; y: number; z: number }
export interface WarehouseLayout { zones: Zone[]; pallets: Pallet[]; cubes: CubeSlot[] }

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

    const width = pallet.x1 - pallet.x0;
    const depth = pallet.z1 - pallet.z0;
    const cols = Math.max(1, Math.floor(width / PITCH));
    const rows = Math.max(1, Math.floor(depth / PITCH));
    const perLayer = cols * rows;
    const count = node.data.cubes.length;
    const usedRows = Math.min(rows, Math.ceil(Math.min(perLayer, count) / cols));
    const cx = (pallet.x0 + pallet.x1) / 2;
    const cz = (pallet.z0 + pallet.z1) / 2;

    node.data.cubes.forEach((cube, i) => {
      const layer = Math.floor(i / perLayer);
      const k = i % perLayer;
      cubes.push({
        position: cube.position,
        nodeId: node.data.id,
        role: cube.role,
        x: cx + ((k % cols) - (cols - 1) / 2) * PITCH,
        y: ZONE_TOP + PALLET_H + CUBE / 2 + layer * PITCH,
        z: cz + (Math.floor(k / cols) - (usedRows - 1) / 2) * PITCH,
      });
    });
  }
  return { zones, pallets, cubes };
}