// The ONE place the UI talks to Person 3's cube database. Screens import from here, never lib/cube.
// Uses lib/cube/fake.ts (in memory, resets on reload) until the real lib/cube has applyChange and
// flushSync; then change the import below to "@/lib/cube". Same signatures either way.

import Cube from "cubejs";
import * as cube from "@/lib/cube/fake";
import { applyMoves } from "@/lib/cube/moves";
import type { TreeNode } from "@/lib/cube/types";
import { drawerLabel } from "@/lib/modes";
import type { DrawerKey, LetterRecord } from "@/lib/types";

export type { Change, Entry, SyncStatus, TreeNode } from "@/lib/cube/types";
export const {
  loadTree,
  fileLetter,
  createFolder,
  applyChange,
  flushSync,
  onEntries,
  syncStatus,
  getLog,
  cubeMoves,
  getOrCreateBoxKey,
  keyToScrambles,
  restore,
} = cube;

/** A cube's 54-char facelet string after replaying its moves from solved. */
export function faceletsFor(moves: string[]): string {
  return new Cube(applyMoves(moves)).asString();
}

/** A filed letter: its decrypted record plus its node in the tree (node.id is what applyChange takes). */
export interface LoadedLetter {
  record: LetterRecord;
  node: TreeNode;
}

function files(node: TreeNode): TreeNode[] {
  return node.kind === "file" ? [node] : node.children.flatMap(files);
}

/** Every filed letter in the tree, flattened. */
export async function loadLetters(): Promise<LoadedLetter[]> {
  return files(await loadTree()).map((node) => ({ record: node.record!, node }));
}

/** The drawer's folder under the root (falls back to the root if it doesn't exist). */
export async function folderForDrawer(drawer: DrawerKey): Promise<number> {
  const root = await loadTree();
  return root.children.find((c) => c.kind === "folder" && c.name === drawerLabel(drawer))?.id ?? root.id;
}
