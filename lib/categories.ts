// The ONE list of home-screen categories. To add a category, add one line here:
// the id type, the sidebar, the chips and the colours all follow from it.
//
// Colours are the Megaminx palette with red and pink left out: red is reserved for emergencies,
// orange for "due soon". Each colour's text colour (WCAG AA) is set in components/home/home.css:
// white on blue and purple; dark on green, light blue, lime, yellow, grey, cream and white.

export type CubeColour = "green" | "blue" | "lightBlue" | "lime" | "yellow" | "grey" | "purple" | "cream" | "white";

export const CATEGORY_LIST = [
  { id: "money", label: "Money", colour: "green", icon: "£", carerLabel: "Money task" },
  { id: "housing", label: "Housing", colour: "blue", icon: "⌂", carerLabel: "Housing task" },
  { id: "health", label: "Health", colour: "lightBlue", icon: "✚", carerLabel: "Health task" },
  { id: "work", label: "Work", colour: "lime", icon: "⚒︎", carerLabel: "Work task" },
  { id: "education", label: "Education", colour: "yellow", icon: "✎", carerLabel: "Education task" },
  { id: "admin", label: "Admin & Legal", colour: "grey", icon: "§", carerLabel: "Admin task" },
] as const satisfies readonly { id: string; label: string; colour: CubeColour; icon: string; carerLabel: string }[];

/** Unused so far: pick from these for the next categories. */
export const SPARE_COLOURS: readonly CubeColour[] = ["purple", "cream", "white"];

export type CategoryKey = (typeof CATEGORY_LIST)[number]["id"];

export interface Category {
  id: CategoryKey;
  label: string;
  colour: CubeColour;
  /** Shown beside the label; colour-blind mode also adds a pattern, so colour is never the only signal. */
  icon: string;
  /** What a carer sees when the user hasn't written a carer summary ("Money task"). */
  carerLabel: string;
}

/** Look up a category by id. */
export const CATEGORIES = Object.fromEntries(CATEGORY_LIST.map((c) => [c.id, c])) as Record<
  CategoryKey,
  Category
>;

/** What the sidebar and ?category= can hold: a category, "all", or "emergency" (urgent or overdue). */
export type CategoryFilter = CategoryKey | "all" | "emergency";

/** Reads ?category=… safely: anything unknown (or missing) means "all". */
export function parseCategory(value: string | null | undefined): CategoryFilter {
  if (value === "emergency") return "emergency";
  return CATEGORY_LIST.some((c) => c.id === value) ? (value as CategoryKey) : "all";
}
