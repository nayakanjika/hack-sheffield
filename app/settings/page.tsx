"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { getSettings, saveSettings, subscribeSettings, type Settings } from "@/lib/settings";

export default function SettingsPage() {
  // A JSON string keeps the snapshot stable between renders; null on the server.
  const snapshot = useSyncExternalStore(subscribeSettings, () => JSON.stringify(getSettings()), () => null);
  if (snapshot === null) return null;
  const settings = JSON.parse(snapshot) as Settings;

  function update(change: Partial<Settings>) {
    saveSettings({ ...settings, ...change });
  }

  return (
    <main>
      <p>
        <Link href="/">Back to my letters</Link>
      </p>
      <h1>Settings</h1>

      <div className="field">
        <label htmlFor="language">Language</label>
        <select
          id="language"
          value={settings.language}
          onChange={(event) => update({ language: event.target.value })}
        >
          <option value="en" lang="en">
            English
          </option>
          <option value="pl" lang="pl">
            Polski
          </option>
          <option value="ar" lang="ar">
            العربية
          </option>
        </select>
      </div>

      <fieldset>
        <legend>Reading level</legend>
        {(["simple", "standard"] as const).map((value) => (
          <label key={value} className="checkbox">
            <input
              type="radio"
              name="readingLevel"
              checked={settings.readingLevel === value}
              onChange={() => update({ readingLevel: value })}
            />
            {value === "simple" ? "Simple" : "Standard"}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Text size</legend>
        {(
          [
            ["small", "Small"],
            ["normal", "Normal"],
            ["large", "Large"],
            ["xlarge", "Extra large"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="checkbox">
            <input
              type="radio"
              name="textSize"
              checked={settings.textSize === value}
              onChange={() => update({ textSize: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Display</legend>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.highContrast}
            onChange={(event) => update({ highContrast: event.target.checked })}
          />
          High contrast
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.dyslexiaFont}
            onChange={(event) => update({ dyslexiaFont: event.target.checked })}
          />
          Dyslexia-friendly font
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.reduceMotion}
            onChange={(event) => update({ reduceMotion: event.target.checked })}
          />
          Reduce motion
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.colourBlind}
            onChange={(event) => update({ colourBlind: event.target.checked })}
          />
          Colour-blind friendly
        </label>
      </fieldset>

      {/* TODO: /backup is Person 4's screen. */}
      <p>
        <Link href="/backup">Back up your box key</Link>
      </p>
      <p>
        <Link href="/backup?mode=restore">Restore from backup</Link>
      </p>
    </main>
  );
}
