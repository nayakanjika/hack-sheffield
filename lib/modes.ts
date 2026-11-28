import type { AppMode, DrawerKey } from "./types";

export const DRAWER_KEYS: DrawerKey[] = ["money", "housing", "health", "legal", "other"];

const LABELS: Record<AppMode, Record<DrawerKey, string>> = {
  letters: {
    money: "Money",
    housing: "Housing",
    health: "Health",
    legal: "Legal",
    other: "Other",
  },
  // Reply challenge: same 5 keys, different meaning.
  feedback: {
    money: "Feedback",
    housing: "Assignment brief",
    health: "Exam info",
    legal: "Deadlines",
    other: "Other",
  },
};

/**
 * Server reads APP_MODE; the browser can only see NEXT_PUBLIC_* vars,
 * so set both to the same value in .env.
 */
export function getMode(): AppMode {
  const raw = process.env.APP_MODE ?? process.env.NEXT_PUBLIC_APP_MODE;
  return raw === "feedback" ? "feedback" : "letters";
}

export function drawerLabel(key: DrawerKey, mode: AppMode = getMode()): string {
  return LABELS[mode][key];
}

export function drawers(mode: AppMode = getMode()): { key: DrawerKey; label: string }[] {
  return DRAWER_KEYS.map((key) => ({ key, label: LABELS[mode][key] }));
}
