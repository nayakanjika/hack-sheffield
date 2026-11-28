/** "council_tax_bill" -> "Council tax bill" */
export function readableLetterType(slug: string): string {
  const words = slug.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Letter";
}

/** "3 days left" / "1 day left" / "Due today" / "Overdue", or null for no or invalid deadline. */
export function timeLeftInWords(isoDate: string | null, today: Date = new Date()): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const due = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((due - now) / 86_400_000);
  if (days < 0) return "Overdue";
  if (days === 0) return "Due today";
  return days === 1 ? "1 day left" : `${days} days left`;
}

/** Maps a record's language code to a speech language tag ("en" becomes "en-GB"). */
export function speechLang(language: string): string {
  return language === "en" ? "en-GB" : language;
}

/** "2026-12-12" ->"Saturday 12 December 2026", or null if it isn't a valid date. */
export function dateInWords(isoDate: string | null): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(date)
    .replace(",", "");
}
