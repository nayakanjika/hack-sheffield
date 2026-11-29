import type { DrawerKey } from "./types";

export const DRAWER_KEYS: DrawerKey[] = ["money", "housing", "health", "legal", "other"];

const LABELS: Record<DrawerKey, string> = {
  money: "Money",
  housing: "Housing",
  health: "Health",
  legal: "Legal",
  other: "Other",
};

/** `_mode` is ignored: there's only one set of labels. Kept so existing callers (lib/cube) still compile. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function drawerLabel(key: DrawerKey, _mode?: "letters"): string {
  return LABELS[key];
}

export function drawers(): { key: DrawerKey; label: string }[] {
  return DRAWER_KEYS.map((key) => ({ key, label: LABELS[key] }));
}
