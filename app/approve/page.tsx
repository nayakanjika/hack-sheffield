"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { approveLetter, type ApproveEdits } from "@/lib/api";
import { dateInWords, readableLetterType } from "@/lib/format";
import { fileLetter, folderForDrawer } from "@/lib/letters";
import { drawers } from "@/lib/modes";
import { safeReturnTo } from "@/lib/scanFlow";
import {
  clearPending,
  parsePending,
  readPendingRaw,
  readReady,
  removeReady,
  savePending,
  type Pending,
} from "@/lib/pending";
import type { DrawerKey } from "@/lib/types";

// All letter text below is rendered as plain React text, never as HTML: it is untrusted.


function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export default function ApprovePage() {
  // undefined on the server, so nothing flashes before the browser reads sessionStorage.
  // A fresh scan wins; otherwise take the first letter scanned from the offline queue.
  const raw = useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => readPendingRaw() ?? (readReady().length ? JSON.stringify(readReady()[0]) : null),
    () => undefined,
  );

  if (raw === undefined) {
    return (
      <main>
        <h1>Check your letter</h1>
      </main>
    );
  }

  const pending = parsePending(raw);
  if (!pending) {
    return (
      <main>
        <h1>Check your letter</h1>
        <p>There&apos;s no letter waiting to be checked.</p>
        <p>
          <Link href="/scan">Scan a letter</Link>
        </p>
      </main>
    );
  }

  return (
    <ApproveForm key={pending.runId} pending={pending} fromReady={readPendingRaw() === null} />
  );
}

function ApproveForm({ pending, fromReady }: { pending: Pending; fromReady: boolean }) {
  const router = useRouter();
  const { runId, proposal } = pending;

  const [drawer, setDrawer] = useState<DrawerKey>(proposal.drawer);
  const [deadline, setDeadline] = useState<string>(proposal.deadline ?? "");
  const [noDeadline, setNoDeadline] = useState<boolean>(proposal.deadline === null);
  const [isBusy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const chosenDeadline = noDeadline || !deadline ? null : deadline;
  const deadlineWords = dateInWords(chosenDeadline);
  const warnings = proposal.flags.filter((f) => f.kind === "warning").length;

  function finish() {
    clearPending();
    if (fromReady) removeReady(runId);
  }

  async function handleFile() {
    setBusy(true);
    setFailed(false);
    try {
      const edits: ApproveEdits = {};
      if (drawer !== proposal.drawer) edits.drawer = drawer;
      if (chosenDeadline !== proposal.deadline) edits.deadline = chosenDeadline;
      savePending(pending); // the fake approveLetter reads it from sessionStorage

      const result = await approveLetter(
        runId,
        true,
        Object.keys(edits).length ? edits : undefined,
      );
      if (!("record" in result)) throw new Error("Letter was not approved");

      await fileLetter(result.record, await folderForDrawer(result.record.drawer));
      finish();
      const back = safeReturnTo(pending.returnTo);
      router.push(back ? `${back}?item=${result.record.id}` : `/letter?id=${result.record.id}`);
    } catch (error) {
      console.error(error);
      setFailed(true);
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    setFailed(false);
    try {
      await approveLetter(runId, false);
    } catch (error) {
      // Nothing was saved either way, so carry on back to Scan.
      console.error(error);
    }
    finish();
    router.push(safeReturnTo(pending.returnTo) ?? "/scan?cancelled=1");
  }

  return (
    <main aria-busy={isBusy}>
      <h1>Check your letter</h1>

      <section className="card" aria-labelledby="letter-from">
        <h2 id="letter-from">{proposal.sender}</h2>
        <p className="muted">{readableLetterType(proposal.letterType)}</p>
        <p>{proposal.summary}</p>
      </section>

      {proposal.todos.length > 0 && (
        <section aria-labelledby="todo-heading">
          <h2 id="todo-heading">What you need to do</h2>
          <ul className="todo-list">
            {proposal.todos.map((todo, index) => (
              <li key={index}>
                {todo.text}
                {todo.due && <span className="muted"> (by {dateInWords(todo.due)})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {warnings > 0 && (
        <p className="warning-count">
          <span aria-hidden="true">⚠ </span>
          {warnings === 1
            ? "1 warning. You'll see the details once it's filed."
            : `${warnings} warnings. You'll see the details once it's filed.`}
        </p>
      )}

      <fieldset className="tiles" disabled={isBusy}>
        <legend>Which drawer should this go in?</legend>
        {drawers().map(({ key: value, label }) => {
          const chosen = value === drawer;
          return (
            <label key={value} className={chosen ? "tile tile-chosen" : "tile"}>
              <input
                type="radio"
                name="drawer"
                value={value}
                checked={chosen}
                onChange={() => setDrawer(value)}
                className="visually-hidden"
              />
              <span className="tile-label">{label}</span>
              {chosen && (
                <span className="tile-chosen-mark">
                  <span aria-hidden="true">✓ </span>Chosen
                </span>
              )}
            </label>
          );
        })}
      </fieldset>

      <div className="deadline">
        <label htmlFor="deadline">Deadline</label>
        <input
          id="deadline"
          type="date"
          value={noDeadline ? "" : deadline}
          disabled={noDeadline || isBusy}
          aria-describedby="deadline-words"
          onChange={(event) => setDeadline(event.target.value)}
        />
        <label className="checkbox">
          <input
            type="checkbox"
            checked={noDeadline}
            disabled={isBusy}
            onChange={(event) => setNoDeadline(event.target.checked)}
          />
          No deadline
        </label>
        <p id="deadline-words" className="muted">
          {deadlineWords ?? "No deadline set."}
        </p>
      </div>

      <div className="actions">
        <button type="button" disabled={isBusy} onClick={handleFile}>
          Looks right, file it
        </button>
        <button type="button" className="secondary" disabled={isBusy} onClick={handleCancel}>
          Cancel
        </button>
      </div>

      <p className="status" aria-live="polite">
        {isBusy ? "Filing your letter…" : ""}
      </p>

      {failed && (
        <p role="alert" className="alert">
          Sorry, we couldn&apos;t file that. Please try again.
        </p>
      )}
    </main>
  );
}
