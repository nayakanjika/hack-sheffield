// View model for the home screen and the carer view, built from real letters (lib/letters.ts on the
// device, or a carer's read-only copy of someone's box). Pure: no storage, no network, no lib/cube
// import, so carer code can use it without touching the device's own box.

import type { CategoryFilter, CategoryKey } from "./categories";
import type { FileStatus, TreeNode } from "./cube/types";
import { readableLetterType } from "./format";
import { DRAWER_KEYS, drawerLabel } from "./modes";
import type { DrawerKey, LetterRecord } from "./types";

// Categories live in lib/categories.ts; re-exported so existing imports keep working.
export { CATEGORIES, type Category, type CategoryKey } from "./categories";

export type ItemStatus = "todo" | "done";

export interface Item {
  /** The letter's node in the cube tree: what applyChange() takes. */
  nodeId: number;
  /** The record's own id (16 hex). */
  id: string;
  /** Who sent it. */
  title: string;
  /** "Council tax bill": also the short, carer-friendly summary. */
  letterType: string;
  category: CategoryKey;
  /** A few words to scan: the letter type and any forms. */
  summaryWords: string[];
  /** ISO date, or null when the letter has no deadline. */
  deadline: string | null;
  /** The plain-language summary. */
  description: string;
  /** A confirmed warning (fine, eviction, missed deadline): counts as an emergency until done. */
  urgent: boolean;
  /** Done = archived, or every to-do ticked. */
  status: ItemStatus;
  read: boolean;
  archived: boolean;
  todosDone: boolean[];
  /** The full letter, for "Show full letter" and the user's own modal. */
  record: LetterRecord;
}

const NO_STATUS: FileStatus = { read: false, archived: false, todosDone: [] };

/**
 * One filed letter → the card model. `drawer` is the drawer folder the letter is in now: moving a
 * letter changes its folder, not record.drawer (which stays as the AI first filed it).
 */
export function toItem(record: LetterRecord, node: Pick<TreeNode, "id" | "status">, drawer?: DrawerKey): Item {
  const status = node.status ?? NO_STATUS;
  const todosDone = record.todos.map((_, i) => Boolean(status.todosDone[i]));
  const allTicked = record.todos.length > 0 && todosDone.every(Boolean);
  return {
    nodeId: node.id,
    id: record.id,
    title: record.sender,
    letterType: readableLetterType(record.letterType),
    category: drawer ?? record.drawer,
    summaryWords: [readableLetterType(record.letterType), ...record.forms.map((f) => f.name)].slice(0, 4),
    deadline: record.deadline,
    description: record.summary,
    urgent: record.flags.some((f) => f.kind === "warning" && !f.uncertain),
    status: status.archived || allTicked ? "done" : "todo",
    read: status.read,
    archived: status.archived,
    todosDone,
    record,
  };
}

/** The drawer a folder name stands for (this mode's labels), if any. */
function drawerForFolder(name: string): DrawerKey | undefined {
  return DRAWER_KEYS.find((key) => drawerLabel(key) === name);
}

/** Every file in a tree (a device's own box, or a carer's read-only copy), as items. */
export function itemsFromTree(node: TreeNode, drawer?: DrawerKey): Item[] {
  if (node.kind === "file") return node.record ? [toItem(node.record, node, drawer)] : [];
  const here = node.parentId === 0 && node.id !== 0 ? (drawerForFolder(node.name) ?? drawer) : drawer;
  return node.children.flatMap((child) => itemsFromTree(child, here));
}

/**
 * True when the backup service couldn't be reached (network down, or the server failed: e.g. Solana
 * isn't configured), as opposed to scrambles that don't match a backup.
 */
export function isServiceError(err: unknown): boolean {
  if (err instanceof TypeError) return true; // fetch failed: offline or server unreachable
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === "number" && status >= 500;
}

/** Whole days from today to the deadline (negative = overdue), or null if there isn't a valid one. */
export function daysUntil(isoDate: string | null, today: Date = new Date()): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const due = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86_400_000);
}

/** Due within this many days (and not overdue) counts as "soon": the orange warning. */
export const SOON_DAYS = 3;

type UrgencyInput = Pick<Item, "urgent" | "deadline" | "status">;

/** Needs attention = a confirmed warning, or expired (past its deadline), and not done yet. */
export function isEmergency(item: UrgencyInput): boolean {
  if (item.status === "done") return false;
  const days = daysUntil(item.deadline);
  return item.urgent || (days !== null && days < 0);
}

/** "emergency" (red), "soon" (orange, within 3 days) or "later" (no highlight). */
export function urgency(item: UrgencyInput): "emergency" | "soon" | "later" {
  if (isEmergency(item)) return "emergency";
  if (item.status === "done") return "later";
  const days = daysUntil(item.deadline);
  return days !== null && days <= SOON_DAYS ? "soon" : "later";
}

/** "Mon 7 Dec" (short) or "Monday 7 December 2026" (long); "No deadline" when there isn't one. */
export function formatDeadline(isoDate: string | null, style: "short" | "long"): string {
  if (!isoDate || daysUntil(isoDate) === null) return "No deadline";
  const [y, m, d] = isoDate.split("-").map(Number);
  const options: Intl.DateTimeFormatOptions =
    style === "short"
      ? { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }
      : { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-GB", options).format(new Date(Date.UTC(y, m - 1, d))).replace(",", "");
}

/** "Expired 2 days ago", "Due today", "Due tomorrow", "Due in 3 days", or null if it's further off. */
export function urgencyLabel(isoDate: string | null): string | null {
  const days = daysUntil(isoDate);
  if (days === null || days > SOON_DAYS) return null;
  if (days < 0) return days === -1 ? "Expired yesterday" : `Expired ${-days} days ago`;
  if (days === 0) return "Due today";
  return days === 1 ? "Due tomorrow" : `Due in ${days} days`;
}

/** Sort key: no deadline sorts last. */
const deadlineKey = (item: { deadline: string | null }) => item.deadline ?? "9999-12-31";

/**
 * Items for a sidebar filter: emergencies first, then to-do before done, then nearest deadline.
 * Archived letters are left out unless `includeArchived`.
 */
export function filterItems(items: Item[], filter: CategoryFilter, includeArchived = false): Item[] {
  return items
    .filter((item) => includeArchived || !item.archived)
    .filter((item) => (filter === "all" ? true : filter === "emergency" ? isEmergency(item) : item.category === filter))
    .sort(
      (x, y) =>
        Number(isEmergency(y)) - Number(isEmergency(x)) ||
        Number(x.status === "done") - Number(y.status === "done") ||
        deadlineKey(x).localeCompare(deadlineKey(y)),
    );
}

/** How many items each filter would show (archived left out), for the sidebar counts. */
export function countByCategory(items: Item[]): Record<CategoryFilter, number> {
  const shown = items.filter((item) => !item.archived);
  const counts = { all: shown.length, emergency: 0 } as Record<CategoryFilter, number>;
  for (const item of shown) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
    if (isEmergency(item)) counts.emergency += 1;
  }
  return counts;
}
