import "server-only";
import { CATEGORIES } from "@/lib/categories";
import { isEmergency, type Item } from "@/lib/items";
import { CARER_ITEM_FIELDS, type CarerItem } from "./types";

const MAX_SUMMARY = 40;

/**
 * Defence in depth for the user-written carer summary: strip money amounts, emails, UK postcodes,
 * and any run of 3+ digits (phone, account and reference numbers). The user writes this text
 * for the carer, but a slip like "Pay £186 ref 4471" still never reaches them.
 */
export function redactCarerText(text: string): string {
  return text
    .replace(/[£$€]\s*\d[\d,.]*(\s*(p|k|m))?/gi, "[amount]")
    .replace(/\b\d[\d,.]*\s*(pounds?|pence|quid|gbp|eur|usd)\b/gi, "[amount]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, "[postcode]")
    .replace(/(?:\+?\d[\s-]?){3,}/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SUMMARY);
}

/** The ONLY way an Item becomes something a carer sees. Builds a new object from allow-listed fields. */
export function toCarerItem(item: Item): CarerItem {
  const written = item.carerSummary?.trim() ? redactCarerText(item.carerSummary) : "";
  const carerItem: CarerItem = {
    id: item.id,
    category: item.category,
    deadline: item.deadline,
    emergency: isEmergency(item),
    status: item.status,
    summary: written || CATEGORIES[item.category].carerLabel,
  };
  // Belt and braces: fail loudly if this object ever gains a key outside the allow-list.
  for (const key of Object.keys(carerItem)) {
    if (!(CARER_ITEM_FIELDS as readonly string[]).includes(key)) {
      throw new Error(`CarerItem field "${key}" is not on the allow-list`);
    }
  }
  return carerItem;
}

/** Only items the user shared, as CarerItems. */
export function carerItemsFor(items: Item[]): CarerItem[] {
  return items.filter((item) => item.sharedWithCarer).map(toCarerItem);
}
