// What a carer is allowed to see about an item. Safe to import in the browser (types only).
// The server builds these with an explicit allow-list (lib/carer/build.ts); the browser never
// receives a full Item for a carer, so nothing is "hidden in the UI".

import type { CategoryKey } from "@/lib/categories";
import type { ItemStatus } from "@/lib/items";

export interface CarerItem {
  id: string;
  category: CategoryKey;
  /** ISO date "YYYY-MM-DD": the carer view works out "soon" and "overdue" from it. */
  deadline: string;
  /** Urgent or overdue (and not done). */
  emergency: boolean;
  status: ItemStatus;
  /** The user's carer summary (redacted), or a generic label like "Money task". */
  summary: string;
}

/** The allow-list. Exactly these keys, nothing else, ever leave the server for a carer. */
export const CARER_ITEM_FIELDS = ["id", "category", "deadline", "emergency", "status", "summary"] as const;

/** A user the carer is linked to: first name only. */
export interface CarerLinkedUser {
  id: string;
  firstName: string;
}

/** A carer linked to the user, as the user sees them on their profile. */
export interface LinkedCarer {
  id: string;
  firstName: string;
  linkedAt: string;
  /** Last time this carer opened the user's carer view, or null if never. */
  lastViewedAt: string | null;
}
