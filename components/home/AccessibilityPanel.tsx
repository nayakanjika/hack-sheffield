"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { getSettings, saveSettings, subscribeSettings, type Settings } from "@/lib/settings";
import { styles } from "./styles";

// Same saved settings as /settings (lib/settings.ts): changes apply app-wide at once and persist.

const TEXT_SIZES = [
  { value: "small", label: "Small" },
  { value: "normal", label: "Medium" },
  { value: "large", label: "Large" },
] as const;

const SWITCHES = [
  { key: "highContrast", label: "High contrast" },
  { key: "reduceMotion", label: "Reduce motion" },
  { key: "colourBlind", label: "Colour-blind friendly" },
] as const;

export default function AccessibilityPanel({ id, headingId }: { id: string; headingId: string }) {
  // A JSON string keeps the snapshot stable between renders; null on the server.
  const snapshot = useSyncExternalStore(subscribeSettings, () => JSON.stringify(getSettings()), () => null);
  if (snapshot === null) return null;
  const settings = JSON.parse(snapshot) as Settings;
  const update = (change: Partial<Settings>) => saveSettings({ ...settings, ...change });
  // "Extra large" from the full Settings page counts as Large here.
  const size = settings.textSize === "xlarge" ? "large" : settings.textSize;

  return (
    <div id={id} role="dialog" aria-labelledby={headingId} className={styles.panel}>
      <h2 id={headingId}>Accessibility</h2>

      <fieldset>
        <legend>Text size</legend>
        <div className={styles.segmented}>
          {TEXT_SIZES.map(({ value, label }) => (
            <label key={value} className={styles.segment}>
              <input
                type="radio"
                name="a11y-text-size"
                value={value}
                checked={size === value}
                onChange={() => update({ textSize: value })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Display</legend>
        {SWITCHES.map(({ key, label }) => (
          <label key={key} className={styles.switchRow}>
            {label}
            <input
              type="checkbox"
              role="switch"
              checked={settings[key]}
              onChange={(event) => update({ [key]: event.target.checked })}
            />
          </label>
        ))}
      </fieldset>

      <Link href="/settings" className={styles.panelLink}>
        All settings
      </Link>
    </div>
  );
}
