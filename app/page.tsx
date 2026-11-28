"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import VoiceSearch from "@/components/VoiceSearch";
import WallSlot from "@/components/WallSlot";
import { dateInWords, timeLeftInWords } from "@/lib/format";
import { loadLetters, type LoadedLetter } from "@/lib/letters";
import { drawerLabels } from "@/lib/modes";
import { prefersReducedMotion } from "@/lib/motion";
import { READY_EVENT, readReady } from "@/lib/pending";

// Letter text is untrusted: rendered as plain React text only.

type View = "list" | "wall";
const VIEW_KEY = "cubicle.homeView";
const VIEW_EVENT = "cubicle:homeView";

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

function subscribeReady(onChange: () => void) {
  window.addEventListener(READY_EVENT, onChange);
  return () => window.removeEventListener(READY_EVENT, onChange);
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
  const readyCount = useSyncExternalStore(subscribeReady, () => readReady().length, () => 0);
  const [letters, setLetters] = useState<LoadedLetter[] | null>(null);

  useEffect(() => {
    let active = true;
    loadLetters().then((all) => {
      if (active) setLetters([...all].sort(byDeadline));
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main>
      <header className="top-bar">
        <Link href="/settings">Settings</Link>
      </header>

      <h1>My letters</h1>
      {readyCount > 0 && (
        <Link href="/approve" className="notice">
          {readyCount === 1 ? "1 letter ready to review" : `${readyCount} letters ready to review`}
        </Link>
      )}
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

          {view === "list" ? (
            <ul className="letter-list">
              {letters.map((letter) => {
                const { record } = letter;
                const deadline = dateInWords(record.deadline);
                const warnings = warningCount(letter);
                return (
                  <li key={record.id}>
                    <Link href={`/letter?id=${record.id}`} className="letter-card">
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
              letters={letters}
              onOpen={(id) => router.push(`/letter?id=${id}`)}
              highlightId={highlightId}
              reduceMotion={prefersReducedMotion()}
            />
          )}
        </>
      )}
    </main>
  );
}
