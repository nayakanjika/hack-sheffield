"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { BackendPanels, CubeLogPanel, OutsiderWall } from "@/components/Backend";
import ChangesBar from "@/components/ChangesBar";
import FolderTree from "@/components/FolderTree";
import LetterView from "@/components/LetterView";
import VoiceSearch from "@/components/VoiceSearch";
import WallSlot from "@/components/WallSlot";
import { dateInWords, timeLeftInWords } from "@/lib/format";
import { loadLetters, onEntries, type LoadedLetter } from "@/lib/letters";
import { drawerLabel } from "@/lib/modes";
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

const WIDE = "(min-width: 64rem)";

function subscribeWide(onChange: () => void) {
  const media = matchMedia(WIDE);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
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
  return letter.record.flags.filter((f) => f.kind === "warning").length;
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
  const wide = useSyncExternalStore(subscribeWide, () => matchMedia(WIDE).matches, () => false);
  const [letters, setLetters] = useState<LoadedLetter[] | null>(null);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"user" | "backend" | "outsider">("user");
  // A pick (tree or wall click) holds until a new ?highlight= arrives (e.g. from voice search).
  const [pick, setPick] = useState<{ id: string; url: string | null } | null>(null);
  const picked = pick && pick.url === highlightId ? pick.id : null;
  const setPicked = (id: string) => setPick({ id, url: highlightId });

  useEffect(() => {
    let active = true;
    const refresh = () =>
      void loadLetters().then((all) => {
        if (active) setLetters([...all].sort(byDeadline));
      });
    refresh();
    const stop = onEntries(refresh);
    return () => {
      active = false;
      stop();
    };
  }, []);

  // Desktop (64rem+): tree | CubeWall | letter panel. Phones: the single column below.
  const shownView = wide ? "wall" : view;
  const shown =
    letters?.filter((l) =>
      [l.record.sender, l.record.letterType, l.record.summary]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ) ?? [];
  const selected = letters?.find((l) => l.record.id === (picked ?? highlightId));

  return (
    <div className="shell">
      <header className="shell-top">
        <p className="top-bar">
          <Link href="/settings">Settings</Link>
        </p>
        <h1>My letters</h1>
        {readyCount > 0 && (
          <Link href="/approve" className="notice">
            {readyCount === 1 ? "1 letter ready to review" : `${readyCount} letters ready to review`}
          </Link>
        )}
        <Link href="/scan" className="button-link big">
          <span aria-hidden="true">📷</span> Scan a letter
        </Link>
        {mode !== "outsider" && (
          <>
            <div className="field">
              <label htmlFor="letter-search">Search your letters</label>
              <input
                id="letter-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <VoiceSearch view={shownView} />
          </>
        )}
        {wide && (
          <div role="group" aria-label="View as" className="toggle">
            {(["user", "backend", "outsider"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={mode === m ? "toggle-on" : "secondary"}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {mode === m && <span aria-hidden="true">✓</span>}
                {m === "user" ? "User" : m === "backend" ? "Backend" : "Outsider"}
              </button>
            ))}
          </div>
        )}
      </header>

      {wide && <ChangesBar />}

      {mode !== "outsider" && (
        <nav className="shell-tree" aria-label="Folders">
          <FolderTree onPick={setPicked} />
        </nav>
      )}

      <main className="shell-centre" aria-label={shownView === "wall" ? "Cube wall" : "Letters"}>
      {mode === "outsider" ? (
        <OutsiderWall />
      ) : letters === null ? (
        <p aria-live="polite">Loading your letters…</p>
      ) : letters.length === 0 ? (
        <p>
          No letters yet. <Link href="/scan">Scan your first one.</Link>
        </p>
      ) : (
        <>
          {!wide && (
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
          )}

          {shownView === "list" ? (
            <ul className="letter-list">
              {shown.map((letter) => {
                const { record } = letter;
                const deadline = dateInWords(record.deadline);
                const warnings = warningCount(letter);
                return (
                  <li key={record.id}>
                    <Link href={`/letter?id=${record.id}`} className="letter-card">
                      <span className="letter-sender">{record.sender}</span>
                      <span className="muted">{drawerLabel(record.drawer)}</span>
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
              onOpen={(id) => (wide ? setPicked(id) : router.push(`/letter?id=${id}`))}
              highlightId={picked ?? highlightId}
              reduceMotion={prefersReducedMotion()}
            />
          )}
        </>
      )}
      </main>

      <aside
        className="shell-letter"
        aria-label={mode === "user" ? "Selected letter" : mode === "backend" ? "Backend" : "CubeLog"}
      >
        {mode === "backend" ? (
          <BackendPanels />
        ) : mode === "outsider" ? (
          <CubeLogPanel />
        ) : selected ? (
          <LetterView key={selected.record.id} letter={selected} panel />
        ) : (
          <p className="muted">Choose a letter on the wall to read it here.</p>
        )}
      </aside>
    </div>
  );
}
