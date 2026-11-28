// TODO: this moves to the Dexie settings table (Person 3's lib/db.ts) later.

export interface Settings {
  language: string;
  readingLevel: "simple" | "standard";
  textSize: "small" | "normal" | "large" | "xlarge";
  highContrast: boolean;
  dyslexiaFont: boolean;
  reduceMotion: boolean;
  /** Adds a pattern and icon to each category colour, so colour is never the only signal. */
  colourBlind: boolean;
}

const STORAGE_KEY = "cubicle.settings";

/** Fired on window whenever settings are saved, so every open screen updates at once. */
export const SETTINGS_EVENT = "cubicle:settings";

/** For useSyncExternalStore: re-read settings when they change here or in another tab. */
export function subscribeSettings(onChange: () => void): () => void {
  window.addEventListener(SETTINGS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const defaults: Settings = {
  language: "en",
  readingLevel: "simple",
  textSize: "normal",
  highContrast: false,
  dyslexiaFont: false,
  reduceMotion: false,
  colourBlind: false,
};

export function getSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaults };
    return { ...defaults, ...(JSON.parse(raw) as Partial<Settings>) };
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
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

const fontSizes: Record<Settings["textSize"], string> = {
  small: "87.5%",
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
  html.dataset.colourBlind = String(settings.colourBlind);
}
