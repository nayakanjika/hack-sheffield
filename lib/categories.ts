// Home-screen categories ARE the letter drawers (lib/types.ts DrawerKey, labels in lib/modes.ts).
// We adapt to the drawers, not the other way round: labels come from drawerLabel(). Colour and
// icon are per drawer key.
//
// Colours are the warehouse's section colours (components/wall/theme.ts frames), so a drawer looks
// the same on every screen. Red stays reserved for emergencies, orange for "due soon".

import { DRAWER_KEYS, drawerLabel } from "./modes";
import type { DrawerKey } from "./types";

export type CubeColour = "teal" | "rose" | "purple" | "amber" | "blue" | "olive";

export type CategoryKey = DrawerKey;

export interface Category {
  id: CategoryKey;
  label: string;
  colour: CubeColour;
  /** Shown beside the label; colour-blind mode also adds a pattern, so colour is never the only signal. */
  icon: string;
}

/** Same order as the warehouse frames: folder 0 teal, 1 rose, 2 purple, 3 amber, 4 blue. */
const COLOURS: Record<DrawerKey, CubeColour> = {
  money: "teal",
  housing: "rose",
  health: "purple",
  legal: "amber",
  other: "blue",
};

const ICONS: Record<DrawerKey, string> = { money: "£", housing: "⌂", health: "✚", legal: "§", other: "●" };

/** Unused so far: pick from these if more drawers are ever added. */
export const SPARE_COLOURS: readonly CubeColour[] = ["olive"];

/** One entry per drawer, in drawer order. */
export const CATEGORY_LIST: Category[] = DRAWER_KEYS.map((id) => ({
  id,
  label: drawerLabel(id),
  colour: COLOURS[id],
  icon: ICONS[id],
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
