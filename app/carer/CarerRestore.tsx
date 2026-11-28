"use client";

import { useState } from "react";
// TODO(Chris): swap to "@/lib/cube" once the real restore() is built. Same signature.
import { restore } from "@/lib/cube/fake";
import { WrongKeyError } from "@/lib/cube/box";
import type { TreeNode } from "@/lib/cube/types";
import { drawerLabel } from "@/lib/modes";
import type { LetterRecord } from "@/lib/types";

const USING_DEMO_DATA = true;

function letters(node: TreeNode): LetterRecord[] {
  if (node.kind === "file") return node.record ? [node.record] : [];
  return node.children.flatMap(letters);
}

const byDeadline = (a: LetterRecord, b: LetterRecord) =>
  (a.deadline ?? "9999-12-31").localeCompare(b.deadline ?? "9999-12-31");

function formatDate(iso: string | null) {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

export function CarerRestore() {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<LetterRecord[] | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!permission) {
      setError("Please confirm you have the person's permission.");
      return;
    }
    if (!first.trim() || !second.trim()) {
      setError("Please enter both backup scrambles.");
      return;
    }
    setBusy(true);
    try {
      const tree = await restore([first.trim(), second.trim()]);
      setRecords(letters(tree).sort(byDeadline));
    } catch (err) {
      setError(
        err instanceof WrongKeyError
          ? "Those scrambles don't match a backup. Check each move and try again."
          : "Couldn't open the letters right now. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setRecords(null);
    setFirst("");
    setSecond("");
    setPermission(false);
  }

  if (records) {
    return (
      <section className="mt-6" aria-labelledby="letters-heading">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="letters-heading" className="text-2xl font-semibold">
            Their letters ({records.length})
          </h2>
          <button
            type="button"
            onClick={close}
            className="min-h-11 rounded border-2 border-current px-5 font-semibold focus:outline-4 focus:outline-offset-2"
          >
            Close letters
          </button>
        </div>
        {USING_DEMO_DATA && (
          <p role="note" className="mt-3 rounded border border-dashed border-current p-3">
            Demo data: real restore from scrambles isn&apos;t connected yet.
          </p>
        )}
        {records.length === 0 && <p className="mt-4">No letters in this backup.</p>}
        <ul className="mt-4 space-y-4">
          {records.map((r) => (
            <li key={r.id} className="rounded border border-current p-4">
              <h3 className="text-xl font-semibold">
                {r.sender} <span className="font-normal">· {r.letterType}</span>
              </h3>
              <p className="mt-1 text-sm">
                Drawer: {drawerLabel(r.drawer)}
                {r.deadline && <> · Act by <strong>{formatDate(r.deadline)}</strong></>}
              </p>
              <p className="mt-2 text-lg">{r.summary}</p>
              {r.todos.length > 0 && (
                <>
                  <h4 className="mt-3 font-semibold">To do</h4>
                  <ul className="list-disc pl-6">
                    {r.todos.map((t, i) => (
                      <li key={i}>
                        {t.text}
                        {t.due && <> (by {formatDate(t.due)})</>}
                        {t.uncertain && <em> We&apos;re not sure about this one.</em>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {r.flags.map((f, i) => (
                <div key={i} className="mt-3 border-l-4 border-current pl-3">
                  <p>
                    <strong>
                      <span aria-hidden="true">{f.kind === "warning" ? "⚠️ " : "ℹ️ "}</span>
                      {f.kind === "warning" ? "Warning" : "Note"}:
                    </strong>{" "}
                    {f.text}
                    {f.uncertain && <em> We&apos;re not sure about this one.</em>}
                  </p>
                  <blockquote className="mt-1 italic">“{f.quote}”</blockquote>
                  {f.kind === "warning" && (
                    <p className="mt-1 text-sm">This isn&apos;t legal advice. Check with Citizens Advice.</p>
                  )}
                </div>
              ))}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5" aria-describedby="restore-help">
      <h2 className="text-2xl font-semibold">Open someone&apos;s letters</h2>
      <p id="restore-help">
        Ask the person for their two backup scrambles (from their backup key screen). Nothing is saved on this
        device after you close the letters.
      </p>
      <div>
        <label htmlFor="scramble-1" className="block text-lg font-semibold">
          First scramble
        </label>
        <textarea
          id="scramble-1"
          value={first}
          onChange={(e) => setFirst(e.target.value)}
          rows={2}
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. R U2 F' L D2 …"
          className="mt-1 w-full rounded border-2 border-current p-3 font-mono text-lg focus:outline-4"
        />
      </div>
      <div>
        <label htmlFor="scramble-2" className="block text-lg font-semibold">
          Second scramble
        </label>
        <textarea
          id="scramble-2"
          value={second}
          onChange={(e) => setSecond(e.target.value)}
          rows={2}
          autoComplete="off"
          spellCheck={false}
          className="mt-1 w-full rounded border-2 border-current p-3 font-mono text-lg focus:outline-4"
        />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-lg">
        <input
          type="checkbox"
          checked={permission}
          onChange={(e) => setPermission(e.target.checked)}
          className="h-6 w-6"
        />
        I have this person&apos;s permission to read their letters
      </label>
      {error && (
        <p role="alert" className="rounded border-2 border-current p-3 font-semibold">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded bg-black px-6 text-lg font-semibold text-white focus:outline-4 focus:outline-offset-2 disabled:opacity-60 dark:bg-white dark:text-black"
      >
        {busy ? "Opening…" : "Open letters"}
      </button>
    </form>
  );
}
