// Home screen data. The ONE place the home grid gets its items from:
// swap getItems() for a real API call later and nothing else needs to change.

export type CategoryKey = "money" | "health" | "housing" | "legal" | "work" | "other";

export interface Item {
  id: string;
  title: string;
  category: CategoryKey;
  summaryWords: string[];
  /** ISO date, "YYYY-MM-DD". */
  deadline: string;
  description: string;
}

type CubeColour = "red" | "orange" | "yellow" | "green" | "blue" | "white";

export interface Category {
  label: string;
  colour: CubeColour;
  /** Shown next to the colour in colour-blind mode, so colour is never the only signal. */
  icon: string;
}

/** Each category gets its own cube sticker colour. */
export const CATEGORIES: Record<CategoryKey, Category> = {
  money: { label: "Money", colour: "red", icon: "£" },
  health: { label: "Health", colour: "green", icon: "✚" },
  housing: { label: "Housing", colour: "blue", icon: "⌂" },
  legal: { label: "Legal", colour: "orange", icon: "§" },
  work: { label: "Work & benefits", colour: "yellow", icon: "★" },
  other: { label: "Other", colour: "white", icon: "●" },
};

/** Today plus `days`, as "YYYY-MM-DD" (so the demo always has items due soon and overdue). */
function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Mock items: realistic but invented. No real people, addresses or reference numbers.
const MOCK_ITEMS: Item[] = [
  {
    id: "council-tax",
    title: "Council tax reminder",
    category: "money",
    summaryWords: ["council tax", "missed payment", "£186.40"],
    deadline: inDays(5),
    description:
      "Riverside City Council says your November council tax payment of £186.40 was missed. Pay by the deadline to keep paying monthly. If you don't, you may have to pay the rest of the year's bill at once.",
  },
  {
    id: "gp-appointment",
    title: "GP appointment",
    category: "health",
    summaryWords: ["appointment", "blood test", "bring ID"],
    deadline: inDays(9),
    description:
      "Valley General Practice has booked you a blood test at 10:20am. Don't eat for 8 hours before. Bring photo ID and a list of any medicines you take. Call to rearrange if you can't make it.",
  },
  {
    id: "parking-fine",
    title: "Parking charge notice",
    category: "legal",
    summaryWords: ["parking", "£60 if paid early", "appeal"],
    deadline: inDays(-2),
    description:
      "ParkSafe Enforcement Ltd says your car overstayed in a retail car park. The charge is £100, cut to £60 if paid within 14 days. You can appeal if you think the charge is wrong, for example if the signs weren't clear.",
  },
  {
    id: "tenancy-renewal",
    title: "Tenancy renewal",
    category: "housing",
    summaryWords: ["tenancy", "rent change", "sign and return"],
    deadline: inDays(21),
    description:
      "Northgate Housing Association is offering a new 12-month tenancy. Rent goes up by £14 a month from the start date. Sign and return the agreement, or contact them if you want to talk about the new rent.",
  },
  {
    id: "energy-bill",
    title: "Energy bill",
    category: "money",
    summaryWords: ["electricity", "direct debit", "meter reading"],
    deadline: inDays(12),
    description:
      "Brightwater Energy has sent your quarterly bill. Your direct debit will go up to £78 a month. Send a meter reading so the next bill is based on what you really used, not an estimate.",
  },
  {
    id: "benefits-review",
    title: "Universal Credit review",
    category: "work",
    summaryWords: ["review", "upload payslips", "journal"],
    deadline: inDays(1),
    description:
      "You've been asked to upload your last two payslips to your online journal. If you don't, your payment may be delayed. Ask your work coach if you need help uploading them.",
  },
  {
    id: "repair-visit",
    title: "Boiler repair visit",
    category: "housing",
    summaryWords: ["repair", "engineer visit", "8am to 1pm"],
    deadline: inDays(3),
    description:
      "An engineer will come to repair your boiler between 8am and 1pm. Make sure someone over 18 is at home and the boiler cupboard is clear.",
  },
  {
    id: "voter-registration",
    title: "Electoral register check",
    category: "other",
    summaryWords: ["voting", "check details", "reply online"],
    deadline: inDays(30),
    description:
      "The Electoral Registration Office asks you to check who lives at your address. If nothing has changed you don't need to do anything. If someone has moved in or out, reply online.",
  },
];

/** TODO: replace with the real API (e.g. fetch("/api/items")). Same return type. */
export async function getItems(): Promise<Item[]> {
  return MOCK_ITEMS;
}

/** Whole days from today to the deadline (negative = overdue), or null if it isn't a valid date. */
export function daysUntil(isoDate: string, today: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const due = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86_400_000);
}

/** "overdue", "soon" (within a week) or "later": drives the deadline highlight. */
export function urgency(isoDate: string): "overdue" | "soon" | "later" {
  const days = daysUntil(isoDate);
  if (days === null) return "later";
  if (days < 0) return "overdue";
  return days <= 7 ? "soon" : "later";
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

/** "Overdue by 2 days", "Due today", "Due tomorrow", "Due in 5 days", or null if it's more than a week off. */
export function urgencyLabel(isoDate: string): string | null {
  const days = daysUntil(isoDate);
  if (days === null || days > 7) return null;
  if (days < 0) return days === -1 ? "Overdue by 1 day" : `Overdue by ${-days} days`;
  if (days === 0) return "Due today";
  return days === 1 ? "Due tomorrow" : `Due in ${days} days`;
}
