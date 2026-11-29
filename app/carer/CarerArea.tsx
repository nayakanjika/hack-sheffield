"use client";

// The carer's side, after Auth0 login. Opens someone's box READ-ONLY with viewBoxReadOnly() (a
// throwaway copy, deleted at once): never restore(), which would replace this device's own box.
// The scrambles and letters live only in React state: no localStorage, cookies, URL or logs.
// "Close letters" drops them; logging out is a full page load, which drops them too.
// No lib/letters import here: that module manages the device's own box.

import { Suspense, useId, useState, type FormEvent } from "react";
import CarerDashboard from "@/components/home/CarerDashboard";
import { styles } from "@/components/home/styles";
import { WrongKeyError } from "@/lib/cube/box";
import { BadScramblesError } from "@/lib/cube/restore";
import { isServiceError, itemsFromTree, type Item } from "@/lib/items";
import { NoBackupError, viewBoxReadOnly } from "./viewBox";

function friendlyError(err: unknown): string {
  if (isServiceError(err)) {
    return "Couldn't reach the backup service. Check your connection and try again in a moment.";
  }
  if (err instanceof NoBackupError) {
    return "No backup found for those scrambles. Check each move, and that their letters have been synced.";
  }
  if (err instanceof WrongKeyError || err instanceof BadScramblesError) {
    return "Those scrambles don't open a backup. Check each move (for example R, U2, F') and try again.";
  }
  return "Couldn't open the letters right now. Check your connection and try again.";
}

export default function CarerArea({ who }: { who: string }) {
  const id = useId();
  const [consent, setConsent] = useState(false);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);

  async function open(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!consent) return setError("Please confirm you have this person's permission first.");
    if (!first.trim() || !second.trim()) return setError("Please enter both scrambles.");
    setBusy(true);
    try {
      const tree = await viewBoxReadOnly([first.trim(), second.trim()]);
      setItems(itemsFromTree(tree));
      // The scrambles have done their job: don't keep them around.
      setFirst("");
      setSecond("");
    } catch (err) {
      setError(friendlyError(err)); // never log the error: it could echo the scrambles
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setItems(null);
    setFirst("");
    setSecond("");
    setConsent(false);
    setError("");
  }

  if (items) {
    return (
      <Suspense fallback={<p className={styles.muted}>Loading…</p>}>
        <CarerDashboard items={items} onClose={close} />
      </Suspense>
    );
  }

  return (
    <section className={styles.loginPanel} aria-labelledby={`${id}-h`}>
      <p className={`${styles.muted} ${styles.small}`}>
        Logged in as <strong>{who}</strong>
      </p>
      <h1 id={`${id}-h`} className={styles.heading}>
        Open someone&apos;s letters
      </h1>
      <div className={styles.alert}>
        <p>
          <strong>Their 2 backup scrambles open ALL of their letters</strong>, in full: names, amounts, everything.
          The simple view you&apos;ll see first is just easier to read; it doesn&apos;t hide anything from you.
        </p>
      </div>
      <p>Nothing is saved on this device. The letters disappear when you close them or log out.</p>

      <form className={styles.loginForm} onSubmit={open} noValidate>
        <label className={styles.consentRow}>
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <span>I have permission from this person to view their letters.</span>
        </label>

        <div className={styles.field}>
          <label htmlFor={`${id}-a`}>First scramble</label>
          <textarea
            id={`${id}-a`}
            rows={2}
            value={first}
            onChange={(event) => setFirst(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. R U2 F' L D2 …"
            className={styles.scrambleInput}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-b`}>Second scramble</label>
          <textarea
            id={`${id}-b`}
            rows={2}
            value={second}
            onChange={(event) => setSecond(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            className={styles.scrambleInput}
          />
        </div>

        {error && (
          <p role="alert" className={styles.error}>
            Error: {error}
          </p>
        )}
        <button type="submit" className={styles.primaryButton} disabled={busy}>
          {busy ? "Opening…" : "Open letters (read-only)"}
        </button>
      </form>
    </section>
  );
}
