// TODO: this moves to the Dexie settings table (Person 3's lib/db.ts) later.

export interface Settings {
  language: string;
  readingLevel: "simple" | "standard";
  textSize: "normal" | "large" | "xlarge";
  highContrast: boolean;
  dyslexiaFont: boolean;
  reduceMotion: boolean;
}

const STORAGE_KEY = "cubicle.settings";

const defaults: Settings = {
  language: "en",
  readingLevel: "simple",
  textSize: "normal",
  highContrast: false,
  dyslexiaFont: false,
  reduceMotion: false,
};

export function getSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      ...defaults,
      ...parsed,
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

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore: the change applies for this visit only
  }
  applySettings(settings);
}

const fontSizes: Record<Settings["textSize"], string> = {
  normal: "100%",
  large: "125%",
  xlarge: "150%",
};

/** Puts the display settings on the html element. */
export function applySettings(settings: Settings): void {
  const html = document.documentElement;
  html.style.fontSize = fontSizes[settings.textSize];
  html.dataset.highContrast = String(settings.highContrast);
  html.dataset.dyslexiaFont = String(settings.dyslexiaFont);
  html.dataset.reduceMotion = String(settings.reduceMotion);
}
