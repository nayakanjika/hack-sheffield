// Real letters (cube database) -> the home screen's Item shape. Pure functions, no browser APIs,
// so lib/items.ts stays importable by server code and this file is easy to test.

import type { CategoryKey } from "./categories";
import type { Item } from "./items";
import type { TreeNode } from "./cube/types";
import { drawers } from "./modes";
import type { AppMode, AskLetter, DrawerKey, LetterRecord } from "./types";

/**
 * AI drawers -> home categories. The AI files into 5 drawers; the home screen has 6 categories.
 * TODO(team): agree one list. Until then Legal and Other both show under "Admin & Legal",
 * and Work / Education stay empty (feedback mode files everything under Education).
 */
export const DRAWER_TO_CATEGORY: Record<DrawerKey, CategoryKey> = {
  money: "money",
  housing: "housing",
  health: "health",
  legal: "admin",
  other: "admin",
};

/** Per-letter settings the cube database doesn't hold (yet). Kept on this device only. */
export interface ItemPrefs {
  sharedWithCarer?: boolean;
  carerSummary?: string;
  /** "Done" for letters that have no to-dos (letters with to-dos use their ticked to-dos). */
  done?: boolean;
}

export interface FiledLetter {
  record: LetterRecord;
  node: TreeNode;
  /** The drawer folder the letter currently sits in (letters can be moved), or null. */
  folderDrawer: DrawerKey | null;
}

/** Walk the tree; each file remembers the nearest drawer folder above it. */
export function filedLetters(root: TreeNode, mode: AppMode): FiledLetter[] {
  const byLabel = new Map(drawers(mode).map((d) => [d.label, d.key] as const));
  const out: FiledLetter[] = [];
  const walk = (node: TreeNode, drawer: DrawerKey | null) => {
    if (node.kind === "file") {
      if (node.record) out.push({ record: node.record, node, folderDrawer: drawer });
      return;
    }
    const here = node.id === root.id ? null : (byLabel.get(node.name) ?? drawer);
    for (const child of node.children) walk(child, here);
  };
  walk(root, null);
  return out;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function letterToItem(letter: FiledLetter, prefs: ItemPrefs | undefined, mode: AppMode): Item {
  const { record, node } = letter;
  const todosDone = node.status?.todosDone ?? [];
  const hasTodos = record.todos.length > 0;
  const done = Boolean(node.status?.archived) || (hasTodos ? record.todos.every((_, i) => todosDone[i]) : Boolean(prefs?.done));
  const drawer = letter.folderDrawer ?? record.drawer;

  return {
    id: record.id,
    title: record.letterType || record.sender,
    category: mode === "feedback" ? "education" : DRAWER_TO_CATEGORY[drawer],
    summaryWords: [record.sender, ...record.todos.slice(0, 2).map((t) => t.text)].map((w) => clip(w, 40)),
    // The home grid expects a string; "" = no deadline (daysUntil returns null, sorted last).
    deadline: record.deadline ?? "",
    description: record.summary,
    status: done ? "done" : "todo",
    sharedWithCarer: prefs?.sharedWithCarer ?? false,
    carerSummary: prefs?.carerSummary,
  };
}

/** The minimal letter info /api/ask needs (never the full record). */
export function toAskLetter(record: LetterRecord): AskLetter {
  return {
    id: record.id,
    sender: record.sender,
    letterType: record.letterType,
    summary: record.summary,
    deadline: record.deadline,
  };
}
