// The ONE list of home-screen categories. To add a category, add one line here:
// the id type, the sidebar, the chips and the colours all follow from it.
//
// Text on each cube colour (WCAG AA, 4.5:1): white on red and blue;
// dark on green, orange, yellow and white (white on green #009E60 is only 3.5:1).

export type CubeColour = "red" | "orange" | "yellow" | "green" | "blue" | "white";

export const CATEGORY_LIST = [
  { id: "money", label: "Money", colour: "green", icon: "£" },
  { id: "housing", label: "Housing", colour: "blue", icon: "⌂" },
  { id: "health", label: "Health", colour: "red", icon: "✚" },
  { id: "work", label: "Work", colour: "orange", icon: "⚒︎" },
  { id: "education", label: "Education", colour: "yellow", icon: "✎" },
  { id: "admin", label: "Admin & Legal", colour: "white", icon: "§" },
] as const satisfies readonly { id: string; label: string; colour: CubeColour; icon: string }[];

export type CategoryKey = (typeof CATEGORY_LIST)[number]["id"];

export interface Category {
  id: CategoryKey;
  label: string;
  colour: CubeColour;
  /** Shown beside the label; colour-blind mode also adds a pattern, so colour is never the only signal. */
  icon: string;
}

/** Look up a category by id. */
export const CATEGORIES = Object.fromEntries(CATEGORY_LIST.map((c) => [c.id, c])) as Record<
  CategoryKey,
  Category
>;

/** "All" plus every category id: what the sidebar and ?category= can hold. */
export type CategoryFilter = CategoryKey | "all";

/** Reads ?category=… safely: anything unknown (or missing) means "all". */
export function parseCategory(value: string | null | undefined): CategoryFilter {
  return CATEGORY_LIST.some((c) => c.id === value) ? (value as CategoryKey) : "all";
}
