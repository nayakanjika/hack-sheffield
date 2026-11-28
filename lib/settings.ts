// TODO: this moves to the Dexie settings table (Person 3's lib/db.ts) later.

export interface Settings {
  language: string;
  readingLevel: "simple" | "standard";
}

const STORAGE_KEY = "cubicle.settings";

const defaults: Settings = {
  language: "en",
  readingLevel: "simple",
};

export function getSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      language: typeof parsed.language === "string" ? parsed.language : defaults.language,
      readingLevel:
        parsed.readingLevel === "simple" || parsed.readingLevel === "standard"
          ? parsed.readingLevel
          : defaults.readingLevel,
    };
  } catch {
    return { ...defaults };
  }
}
