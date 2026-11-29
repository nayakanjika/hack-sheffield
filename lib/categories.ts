// Home-screen categories ARE the letter drawers (lib/types.ts DrawerKey, labels in lib/modes.ts).
// We adapt to the drawers, not the other way round: labels come from drawerLabel(), so the Campus
// ("feedback") mode gets its own names automatically. Colour and icon are per drawer key.
//
// Colours are the Megaminx palette with red and pink left out: red is reserved for emergencies,
// orange for "due soon". Text colours (WCAG AA) are set in components/home/home.css.

import { DRAWER_KEYS, drawerLabel, getMode } from "./modes";
import type { DrawerKey } from "./types";

export type CubeColour = "green" | "blue" | "lightBlue" | "lime" | "yellow" | "grey" | "purple" | "cream" | "white";

export type CategoryKey = DrawerKey;

export interface Category {
  id: CategoryKey;
  label: string;
  colour: CubeColour;
  /** Shown beside the label; colour-blind mode also adds a pattern, so colour is never the only signal. */
  icon: string;
}

const COLOURS: Record<DrawerKey, CubeColour> = {
  money: "green",
  housing: "blue",
  health: "lightBlue",
  legal: "grey",
  other: "lime",
};

const ICONS: Record<"letters" | "feedback", Record<DrawerKey, string>> = {
  letters: { money: "£", housing: "⌂", health: "✚", legal: "§", other: "●" },
  // Campus mode: Feedback, Assignment brief, Exam info, Deadlines, Other.
  feedback: { money: "✎", housing: "☰", health: "✓", legal: "◷", other: "●" },
};

/** Unused so far: pick from these if more drawers are ever added. */
export const SPARE_COLOURS: readonly CubeColour[] = ["yellow", "purple", "cream", "white"];

/** One entry per drawer, in drawer order, with this mode's labels. */
export const CATEGORY_LIST: Category[] = DRAWER_KEYS.map((id) => ({
  id,
  label: drawerLabel(id),
  colour: COLOURS[id],
  icon: ICONS[getMode()][id],
}));

/** Look up a category by drawer key. */
export const CATEGORIES = Object.fromEntries(CATEGORY_LIST.map((c) => [c.id, c])) as Record<CategoryKey, Category>;

/** What the sidebar and ?category= can hold: a drawer, "all", or "emergency" (urgent or overdue). */
export type CategoryFilter = CategoryKey | "all" | "emergency";

/** Reads ?category=… safely: anything unknown (or missing) means "all". */
export function parseCategory(value: string | null | undefined): CategoryFilter {
  if (value === "emergency") return "emergency";
  return (DRAWER_KEYS as string[]).includes(value ?? "") ? (value as CategoryKey) : "all";
}
