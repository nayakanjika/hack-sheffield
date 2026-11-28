// Home screen data. The ONE place the home grid gets its items from:
// swap getItems() for a real API call later and nothing else needs to change.

import type { CategoryFilter, CategoryKey } from "./categories";

// Categories live in lib/categories.ts; re-exported so existing imports keep working.
export { CATEGORIES, type Category, type CategoryKey } from "./categories";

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
}

/** Today plus `days`, as "YYYY-MM-DD" (so the demo always has items due soon and overdue). */
function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Mock items: realistic but invented. No real people, addresses or reference numbers.
// At least 2 per category, so every sidebar filter has something to show.
const MOCK_ITEMS: Item[] = [
  // Money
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
    id: "energy-bill",
    title: "Energy bill",
    category: "money",
    summaryWords: ["electricity", "direct debit", "meter reading"],
    deadline: inDays(12),
    description:
      "Brightwater Energy has sent your quarterly bill. Your direct debit will go up to £78 a month. Send a meter reading so the next bill is based on what you really used, not an estimate.",
  },
  {
    id: "water-bill",
    title: "Water bill",
    category: "money",
    summaryWords: ["water", "yearly bill", "payment plan"],
    deadline: inDays(26),
    description:
      "Valley Water has sent this year's bill of £412. You can pay in one go or set up 10 monthly payments. Ask about their support scheme if you're on a low income.",
  },
  // Housing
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
    id: "repair-visit",
    title: "Boiler repair visit",
    category: "housing",
    urgent: true,
    summaryWords: ["repair", "engineer visit", "8am to 1pm"],
    deadline: inDays(3),
    description:
      "An engineer will come to repair your boiler between 8am and 1pm. Make sure someone over 18 is at home and the boiler cupboard is clear.",
  },
  {
    id: "gas-safety",
    title: "Gas safety check",
    category: "housing",
    summaryWords: ["gas safety", "yearly check", "access needed"],
    deadline: inDays(-1),
    description:
      "Your landlord needs to do the yearly gas safety check. The visit was due yesterday. Call to book a new time: the law says the check must be done every year.",
  },
  // Health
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
    id: "dentist-reminder",
    title: "Dentist check-up",
    category: "health",
    summaryWords: ["dentist", "check-up", "confirm by text"],
    deadline: inDays(16),
    description:
      "Northgate Dental reminds you about your 6-month check-up at 2:40pm. Reply YES to the text to confirm, or call them to change the time.",
  },
  {
    id: "prescription",
    title: "Prescription review",
    category: "health",
    summaryWords: ["medicine review", "pharmacist", "phone call"],
    deadline: inDays(2),
    description:
      "Your pharmacist would like a short phone call to review your repeat prescription before it is renewed. Have your medicines in front of you when they call.",
  },
  // Work
  {
    id: "benefits-review",
    title: "Universal Credit review",
    category: "work",
    urgent: true,
    summaryWords: ["review", "upload payslips", "journal"],
    deadline: inDays(1),
    description:
      "You've been asked to upload your last two payslips to your online journal. If you don't, your payment may be delayed. Ask your work coach if you need help uploading them.",
  },
  {
    id: "p60",
    title: "P60 end-of-year form",
    category: "work",
    summaryWords: ["tax", "P60", "keep safe"],
    deadline: inDays(40),
    description:
      "Your employer has sent your P60, which shows your pay and tax for the year. You don't need to send it anywhere, but keep it safe: you may need it to claim tax back or apply for a loan.",
  },
  // Education
  {
    id: "school-trip",
    title: "School trip consent",
    category: "education",
    summaryWords: ["school trip", "consent form", "£12"],
    deadline: inDays(4),
    description:
      "Riverside Primary is taking Year 4 to the science museum. Sign the consent form and pay £12 by the deadline. Ask the school office if the cost is a problem: help is available.",
  },
  {
    id: "college-enrolment",
    title: "College enrolment",
    category: "education",
    summaryWords: ["enrolment", "evening course", "bring ID"],
    deadline: inDays(18),
    description:
      "Valley College has a place for you on the evening English course. Enrol online or in person, and bring photo ID and proof of address. The course is free if you're on certain benefits.",
  },
  // Admin & Legal
  {
    id: "parking-fine",
    title: "Parking charge notice",
    category: "admin",
    summaryWords: ["parking", "£60 if paid early", "appeal"],
    deadline: inDays(-2),
    description:
      "ParkSafe Enforcement Ltd says your car overstayed in a retail car park. The charge is £100, cut to £60 if paid within 14 days. You can appeal if you think the charge is wrong, for example if the signs weren't clear.",
  },
  {
    id: "voter-registration",
    title: "Electoral register check",
    category: "admin",
    summaryWords: ["voting", "check details", "reply online"],
    deadline: inDays(30),
    description:
      "The Electoral Registration Office asks you to check who lives at your address. If nothing has changed you don't need to do anything. If someone has moved in or out, reply online.",
  },
  {
    id: "passport-renewal",
    title: "Passport renewal",
    category: "admin",
    summaryWords: ["passport", "renew online", "new photo"],
    deadline: inDays(60),
    description:
      "Your passport expires soon. Renew it online with a new digital photo. It can take up to 3 weeks, so don't leave it until just before you travel.",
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

/** Due within this many days (and not overdue) counts as "soon": the orange warning. */
export const SOON_DAYS = 3;

/** Emergency = marked urgent, or past its deadline. Shown in red, with the word "Emergency". */
export function isEmergency(item: Item): boolean {
  const days = daysUntil(item.deadline);
  return Boolean(item.urgent) || (days !== null && days < 0);
}

/** "emergency" (red), "soon" (orange, within 3 days) or "later" (no highlight). */
export function urgency(item: Item): "emergency" | "soon" | "later" {
  if (isEmergency(item)) return "emergency";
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

/** Items for a sidebar filter: emergencies first in every view, then nearest deadline first. */
export function filterItems(items: Item[], filter: CategoryFilter): Item[] {
  return items
    .filter((item) =>
      filter === "all" ? true : filter === "emergency" ? isEmergency(item) : item.category === filter,
    )
    .sort(
      (x, y) => Number(isEmergency(y)) - Number(isEmergency(x)) || x.deadline.localeCompare(y.deadline),
    );
}

/** How many items each filter would show, for the sidebar counts. */
export function countByCategory(items: Item[]): Record<CategoryFilter, number> {
  const counts = { all: items.length, emergency: 0 } as Record<CategoryFilter, number>;
  for (const item of items) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
    if (isEmergency(item)) counts.emergency += 1;
  }
  return counts;
}
