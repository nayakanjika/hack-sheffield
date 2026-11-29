// Home screen data and helpers. Items are the user's REAL letters: the encrypted cube database on
// this device (lib/letters, synced to Solana), mapped to the Item shape in lib/itemAdapter.ts.
// The cube code is browser-only, so it's loaded lazily inside getItems/updateItem: server code
// that imports helpers or types from this file never pulls it in.

import type { CategoryFilter, CategoryKey } from "./categories";
import { filedLetters, letterToItem, toAskLetter, type FiledLetter, type ItemPrefs } from "./itemAdapter";
import { getMode } from "./modes";
import type { AskLetter } from "./types";

// Categories live in lib/categories.ts; re-exported so existing imports keep working.
export { CATEGORIES, type Category, type CategoryKey } from "./categories";

export type ItemStatus = "todo" | "done";

export interface Item {
  id: string;
  title: string;
  category: CategoryKey;
  summaryWords: string[];
  /** ISO date, "YYYY-MM-DD". */
  deadline: string;
  description: string;
  /** Marked urgent by the sender or the user. Urgent and overdue items count as emergencies. */
  urgent?: boolean;
  status: ItemStatus;
  /** Whether linked carers see this item (as a CarerItem, never in full). On by default for urgent items. */
  sharedWithCarer: boolean;
  /** Short carer-safe text the user can edit ("Bill due"). Empty: the carer sees "<Category> task". */
  carerSummary?: string;
}

/** What the user may change on an item. */
export type ItemPatch = Partial<Pick<Item, "status" | "sharedWithCarer" | "carerSummary">>;

export class NotLoggedInError extends Error {}

// ---- device-only settings per letter (see ItemPrefs) ----
const PREFS_KEY = "cubicle.itemPrefs";

function readPrefs(): Record<string, ItemPrefs> {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Record<string, ItemPrefs>;
  } catch {
    return {};
  }
}

function writePrefs(id: string, prefs: ItemPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), [id]: prefs }));
  } catch {
    // Private mode / storage blocked: the change just won't survive a reload.
  }
}

async function loadFiled(): Promise<FiledLetter[]> {
  const { loadTree } = await import("./letters");
  return filedLetters(await loadTree(), getMode());
}

/** The user's letters as home-screen items. (NotLoggedInError is kept for older callers; never thrown.) */
export async function getItems(): Promise<Item[]> {
  const prefs = readPrefs();
  return (await loadFiled()).map((l) => letterToItem(l, prefs[l.record.id], getMode()));
}

/**
 * Save a change. "Done"/"to do" ticks or unticks the letter's real to-dos (synced with the cube
 * database); letters without to-dos, and the carer-sharing settings, are kept on this device.
 */
export async function updateItem(id: string, patch: ItemPatch): Promise<Item> {
  const letter = (await loadFiled()).find((l) => l.record.id === id);
  if (!letter) throw new Error("That letter isn't here any more");
  const prefs: ItemPrefs = { ...readPrefs()[id] };

  if (patch.status) {
    const done = patch.status === "done";
    if (letter.record.todos.length) {
      const { applyChange } = await import("./letters");
      const ticked = letter.node.status?.todosDone ?? [];
      for (let index = 0; index < letter.record.todos.length; index++) {
        if (Boolean(ticked[index]) !== done) await applyChange(letter.node.id, { type: "todo", index, done });
      }
    } else {
      prefs.done = done;
    }
  }
  if (patch.sharedWithCarer !== undefined) prefs.sharedWithCarer = patch.sharedWithCarer;
  if (patch.carerSummary !== undefined) prefs.carerSummary = patch.carerSummary;
  writePrefs(id, prefs);

  const fresh = (await loadFiled()).find((l) => l.record.id === id);
  if (!fresh) throw new Error("That letter isn't here any more");
  return letterToItem(fresh, prefs, getMode());
}

/** The letters in the shape /api/ask expects, for voice search. */
export async function lettersForAsk(): Promise<AskLetter[]> {
  return (await loadFiled()).map((l) => toAskLetter(l.record));
}

/** Whole days from today to the deadline (negative = overdue), or null if it isn't a valid date. */
export function daysUntil(isoDate: string, today: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const due = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86_400_000);
}

/** Due within this many days (and not overdue) counts as "soon": the orange warning. */
export const SOON_DAYS = 3;

/** Emergency = marked urgent, or past its deadline. Shown in red, with the word "Emergency". */
export function isEmergency(item: Pick<Item, "urgent" | "deadline" | "status">): boolean {
  if (item.status === "done") return false;
  const days = daysUntil(item.deadline);
  return Boolean(item.urgent) || (days !== null && days < 0);
}

/** "emergency" (red), "soon" (orange, within 3 days) or "later" (no highlight). */
export function urgency(item: Pick<Item, "urgent" | "deadline" | "status">): "emergency" | "soon" | "later" {
  if (isEmergency(item)) return "emergency";
  if (item.status === "done") return "later";
  const days = daysUntil(item.deadline);
  return days !== null && days <= SOON_DAYS ? "soon" : "later";
}

/** "Mon 7 Dec" (short, for cards) or "Monday 7 December 2026" (long, for the modal). */
export function formatDeadline(isoDate: string, style: "short" | "long"): string {
  if (daysUntil(isoDate) === null) return isoDate;
  const [y, m, d] = isoDate.split("-").map(Number);
  const options: Intl.DateTimeFormatOptions =
    style === "short"
      ? { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }
      : { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-GB", options).format(new Date(Date.UTC(y, m - 1, d))).replace(",", "");
}

/** "Overdue by 2 days", "Due today", "Due tomorrow", "Due in 3 days", or null if it's further off. */
export function urgencyLabel(isoDate: string): string | null {
  const days = daysUntil(isoDate);
  if (days === null || days > SOON_DAYS) return null;
  if (days < 0) return days === -1 ? "Overdue by 1 day" : `Overdue by ${-days} days`;
  if (days === 0) return "Due today";
  return days === 1 ? "Due tomorrow" : `Due in ${days} days`;
}

/** Anything the grid can sort and filter: a full Item, or a carer's CarerItem. */
interface Filterable {
  category: CategoryKey;
  deadline: string;
}

/**
 * Items for a sidebar filter: emergencies first in every view, then nearest deadline first.
 * `emergency` says which items count as emergencies (CarerItems carry their own flag).
 */
export function filterItems<T extends Filterable>(
  items: T[],
  filter: CategoryFilter,
  emergency: (item: T) => boolean = isEmergency as unknown as (item: T) => boolean,
): T[] {
  return items
    .filter((item) => (filter === "all" ? true : filter === "emergency" ? emergency(item) : item.category === filter))
    .sort(
      (x, y) =>
        Number(emergency(y)) - Number(emergency(x)) ||
        (x.deadline || "9999-12-31").localeCompare(y.deadline || "9999-12-31"), // no deadline: last
    );
}

/** How many items each filter would show, for the sidebar counts. */
export function countByCategory<T extends Filterable>(
  items: T[],
  emergency: (item: T) => boolean = isEmergency as unknown as (item: T) => boolean,
): Record<CategoryFilter, number> {
  const counts = { all: items.length, emergency: 0 } as Record<CategoryFilter, number>;
  for (const item of items) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
    if (emergency(item)) counts.emergency += 1;
  }
  return counts;
}
