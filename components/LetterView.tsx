"use client";

import Link from "next/link";
import { useState } from "react";
import PlayAloud from "@/components/PlayAloud";
import { dateInWords, readableLetterType, timeLeftInWords } from "@/lib/format";
import { applyChange, type LetterChange } from "@/lib/letters";
import { drawerLabels } from "@/lib/modes";
import type { Drawer, Flag, LetterRecord } from "@/lib/types";

// All letter text is untrusted: it is rendered as plain React text, never as HTML.

const DRAWERS = Object.keys(drawerLabels) as Drawer[];

/** The exact text read aloud, also shown in the "What you'll hear" panel. */
export function spokenText(record: LetterRecord): string {
  const parts = [`Letter from ${record.sender}.`, record.summary];
  if (record.todos.length) {
    parts.push("What you need to do:");
    record.todos.forEach((todo) => {
      const due = dateInWords(todo.due);
      parts.push(due ? `${todo.text}, by ${due}.` : `${todo.text}.`);
    });
  }
  const warnings = record.flags.filter((f) => f.severity === "warning");
  if (warnings.length) {
    parts.push("Things to watch out for:");
    warnings.forEach((flag) => parts.push(flag.text));
  }
  return parts.join("\n");
}

// The quote is copied from the letter, so it is marked with the letter's language for screen readers.
function FlagBlock({ flag, lang }: { flag: Flag; lang: string }) {
  const warning = flag.severity === "warning";
  return (
    <li className={warning ? "flag flag-warning" : "flag flag-info"}>
      <p className="flag-kind">
        <span aria-hidden="true">{warning ? "⚠" : "ℹ"}</span> {warning ? "Warning" : "Note"}
      </p>
      <p>{flag.text}</p>
      <blockquote className="quote" lang={lang}>
        <p>{flag.quote}</p>
      </blockquote>
      {flag.uncertain && <p className="muted">We&apos;re not sure about this one.</p>}
      {warning && (
        <p className="small">
          This isn&apos;t legal advice. Check with{" "}
          <a
            href="https://www.citizensadvice.org.uk/"
            aria-label="Citizens Advice website"
          >
            Citizens Advice
          </a>
          .
        </p>
      )}
    </li>
  );
}

export default function LetterView({ record }: { record: LetterRecord }) {
  const [done, setDone] = useState<boolean[]>(() => record.todos.map(() => false));
  const [pending, setPending] = useState(0);
  const [moveTo, setMoveTo] = useState<Drawer>(record.drawer);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  const deadlineWords = dateInWords(record.deadline);
  const timeLeft = timeLeftInWords(record.deadline);

  async function change(c: LetterChange, success: string) {
    setFailed(false);
    try {
      await applyChange(record.id, c);
      setPending((n) => n + 1);
      setMessage(success);
      return true;
    } catch (error) {
      console.error(error);
      setFailed(true);
      return false;
    }
  }

  async function toggleTodo(index: number, value: boolean) {
    setDone((prev) => prev.map((d, i) => (i === index ? value : d)));
    const ok = await change(
      { kind: "todoDone", index, done: value },
      value ? "To-do ticked." : "To-do unticked.",
    );
    if (!ok) setDone((prev) => prev.map((d, i) => (i === index ? !value : d)));
  }

  function playChange() {
    // TODO: hand pending changes to Person 4's CubeWall animation.
    setPending(0);
    setMessage("");
  }

  return (
    <main className={pending > 0 ? "has-change-bar" : undefined}>
      <p>
        <Link href="/">Back to my letters</Link>
      </p>

      <h1>{record.sender}</h1>
      <ul className="meta">
        <li>{drawerLabels[record.drawer]}</li>
        <li>{readableLetterType(record.letterType)}</li>
        <li>
          {deadlineWords ? (
            <>
              Deadline: {deadlineWords} <strong>({timeLeft})</strong>
            </>
          ) : (
            "No deadline"
          )}
        </li>
      </ul>

      {pending > 0 && (
        <div className="change-ready">
          <p className="badge">
            <span aria-hidden="true">⟳</span> Change ready
          </p>
          <button type="button" onClick={playChange}>
            Play change
          </button>
        </div>
      )}

      <p className="status" aria-live="polite">
        {message}
      </p>
      {failed && (
        <p role="alert" className="alert">
          Sorry, that change didn&apos;t save. Please try again.
        </p>
      )}

      <section aria-labelledby="says-heading">
        <h2 id="says-heading">What it says</h2>
        <p>{record.summary}</p>
      </section>

      <PlayAloud letterId={record.id} language={record.language} text={spokenText(record)} />

      <section aria-labelledby="todo-heading">
        <h2 id="todo-heading">What you need to do</h2>
        {record.todos.length ? (
          <ul className="checklist">
            {record.todos.map((todo, index) => {
              const due = dateInWords(todo.due);
              return (
                <li key={index}>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={done[index]}
                      onChange={(event) => toggleTodo(index, event.target.checked)}
                    />
                    <span>
                      {todo.text}
                      {due && <span className="muted"> (by {due})</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Nothing to do.</p>
        )}
      </section>

      <section aria-labelledby="forms-heading">
        <h2 id="forms-heading">Forms to fill in</h2>
        {record.forms.length ? (
          <ul>
            {record.forms.map((form, index) => (
              <li key={index}>{form}</li>
            ))}
          </ul>
        ) : (
          <p>No forms needed.</p>
        )}
      </section>

      {record.flags.length > 0 && (
        <section aria-labelledby="flags-heading">
          <h2 id="flags-heading">Things to watch out for</h2>
          <ul className="flags">
            {record.flags.map((flag, index) => (
              <FlagBlock key={index} flag={flag} lang={record.language} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="actions-heading" className="letter-actions">
        <h2 id="actions-heading">Sort this letter</h2>
        <div className="move">
          <label htmlFor="move-drawer">Move to another drawer</label>
          <select
            id="move-drawer"
            value={moveTo}
            onChange={(event) => setMoveTo(event.target.value as Drawer)}
          >
            {DRAWERS.map((d) => (
              <option key={d} value={d}>
                {drawerLabels[d]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="secondary"
            disabled={moveTo === record.drawer}
            onClick={() =>
              change({ kind: "moveDrawer", drawer: moveTo }, `Moving to ${drawerLabels[moveTo]}.`)
            }
          >
            Move
          </button>
        </div>
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => change({ kind: "markRead" }, "Marked as read.")}
          >
            Mark as read
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => change({ kind: "archive" }, "Archived.")}
          >
            Archive
          </button>
        </div>
      </section>
    </main>
  );
}
