"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import VoiceSearch from "@/components/VoiceSearch";
import WallSlot from "@/components/WallSlot";
import { dateInWords, timeLeftInWords } from "@/lib/format";
import { loadLetters, type LoadedLetter } from "@/lib/letters";
import { drawerLabels } from "@/lib/modes";
import { useReduceMotion } from "@/lib/motion";
import type { Drawer } from "@/lib/types";

// Letter text is untrusted: rendered as plain React text only.

type View = "list" | "wall";
const VIEW_KEY = "cubicle.homeView";
const VIEW_EVENT = "cubicle:homeView";
const DRAWERS = Object.keys(drawerLabels) as Drawer[];

function subscribeView(onChange: () => void) {
  window.addEventListener(VIEW_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(VIEW_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "wall" ? "wall" : "list";
  } catch {
    return "list";
  }
}

function saveView(view: View) {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // ignore: the choice just won't be remembered
  }
  window.dispatchEvent(new Event(VIEW_EVENT));
}

/** Soonest deadline first, no deadline last, then newest first. */
function byDeadline(a: LoadedLetter, b: LoadedLetter): number {
  const da = a.record.deadline;
  const db = b.record.deadline;
  if (da !== db) {
    if (da === null) return 1;
    if (db === null) return -1;
    return da < db ? -1 : 1;
  }
  return b.record.createdAt.localeCompare(a.record.createdAt);
}

function warningCount(letter: LoadedLetter): number {
  return letter.record.flags.filter((f) => f.severity === "warning").length;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main>
          <h1>My letters</h1>
        </main>
      }
    >
      <Home />
    </Suspense>
  );
}

function Home() {
  const router = useRouter();
  const highlightId = useSearchParams().get("highlight");
  const view = useSyncExternalStore<View>(subscribeView, readView, () => "list");
  const reduceMotion = useReduceMotion();
  const [letters, setLetters] = useState<LoadedLetter[] | null>(null);
  const [drawer, setDrawer] = useState<Drawer | "all">("all");

  useEffect(() => {
    let active = true;
    loadLetters().then((all) => {
      if (active) setLetters([...all].sort(byDeadline));
    });
    return () => {
      active = false;
    };
  }, []);

  const shown = letters?.filter((l) => drawer === "all" || l.record.drawer === drawer) ?? [];

  return (
    <main>
      <header className="top-bar">
        <Link href="/settings">Settings</Link>
      </header>

      <h1>My letters</h1>
      <Link href="/scan" className="button-link big">
        <span aria-hidden="true">📷</span> Scan a letter
      </Link>

      <VoiceSearch view={view} />

      {letters === null ? (
        <p aria-live="polite">Loading your letters…</p>
      ) : letters.length === 0 ? (
        <p>
          No letters yet. <Link href="/scan">Scan your first one.</Link>
        </p>
      ) : (
        <>
          <div className="home-controls">
            <div role="group" aria-label="How to show your letters" className="toggle">
              {(["list", "wall"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={view === v ? "toggle-on" : "secondary"}
                  aria-pressed={view === v}
                  onClick={() => saveView(v)}
                >
                  {view === v && <span aria-hidden="true">✓</span>}
                  {v === "list" ? "List" : "Cube wall"}
                </button>
              ))}
            </div>

            <div className="field">
              <label htmlFor="drawer-filter">Show drawer</label>
              <select
                id="drawer-filter"
                value={drawer}
                onChange={(event) => setDrawer(event.target.value as Drawer | "all")}
              >
                <option value="all">All drawers</option>
                {DRAWERS.map((d) => (
                  <option key={d} value={d}>
                    {drawerLabels[d]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="muted" aria-live="polite">
            {shown.length === 1 ? "1 letter" : `${shown.length} letters`}
          </p>

          {shown.length === 0 ? (
            <p>No letters in this drawer.</p>
          ) : view === "list" ? (
            <ul className="letter-list">
              {shown.map((letter) => {
                const { record } = letter;
                const deadline = dateInWords(record.deadline);
                const warnings = warningCount(letter);
                const found = record.id === highlightId;
                return (
                  <li key={record.id}>
                    <Link
                      href={`/letters/${record.id}`}
                      className={found ? "letter-card letter-card-found" : "letter-card"}
                    >
                      {found && <span className="found">Found it</span>}
                      <span className="letter-sender">{record.sender}</span>
                      <span className="muted">{drawerLabels[record.drawer]}</span>
                      <span>
                        {deadline
                          ? `Deadline: ${deadline} (${timeLeftInWords(record.deadline)})`
                          : "No deadline"}
                      </span>
                      {warnings > 0 && (
                        <span className="warning-count">
                          <span aria-hidden="true">⚠ </span>
                          {warnings === 1 ? "1 warning" : `${warnings} warnings`}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <WallSlot
              letters={shown}
              onOpen={(id) => router.push(`/letters/${id}`)}
              highlightId={highlightId}
              reduceMotion={reduceMotion}
            />
          )}
        </>
      )}
    </main>
  );
}
