// Home screen data and helpers. Items live on the server (lib/store.ts); the browser reads and
// changes them through /api/me/items. Swap the mock store for a real database without touching this.

import type { CategoryFilter, CategoryKey } from "./categories";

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

/** The signed-in user's items. Throws NotLoggedInError on 401/403, so the page can send them to /login. */
export async function getItems(): Promise<Item[]> {
  const res = await fetch("/api/me/items", { cache: "no-store" });
  if (res.status === 401 || res.status === 403) throw new NotLoggedInError();
  if (!res.ok) throw new Error(`Couldn't load items (${res.status})`);
  return ((await res.json()) as { items: Item[] }).items;
}

export async function updateItem(id: string, patch: ItemPatch): Promise<Item> {
  const res = await fetch(`/api/me/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Couldn't save (${res.status})`);
  return ((await res.json()) as { item: Item }).item;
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
    .sort((x, y) => Number(emergency(y)) - Number(emergency(x)) || x.deadline.localeCompare(y.deadline));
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
