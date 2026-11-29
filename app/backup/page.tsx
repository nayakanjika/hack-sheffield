"use client";

// Backup: the box key as 2 cube scrambles, and restoring a box on a new phone.
// No account: these scrambles ARE the backup. Uses lib/letters (this device's own box).

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState, type FormEvent } from "react";
import HomeShell from "@/components/home/HomeShell";
import { styles } from "@/components/home/styles";
import { getOrCreateBoxKey, keyToScrambles, restore, type TreeNode } from "@/lib/letters";
import { isServiceError } from "@/lib/items";
import { scheduleSync } from "@/lib/syncScheduler";

const countFiles = (node: TreeNode): number =>
  node.kind === "file" ? 1 : node.children.reduce((sum, c) => sum + countFiles(c), 0);

const WARNING = "Anyone with these 2 scrambles can read ALL your letters. Only share them with a carer you trust.";

export default function BackupPage() {
  return (
    <HomeShell section="Backup">
      <Suspense fallback={<p className={styles.muted}>Loading…</p>}>
        <Backup />
      </Suspense>
    </HomeShell>
  );
}

function Backup() {
  const restoreFirst = useSearchParams().get("mode") === "restore";
  const restoreRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (restoreFirst) restoreRef.current?.scrollIntoView();
  }, [restoreFirst]);

  return (
    <>
      <h1 className={styles.heading}>Backup</h1>
      <p>
        Your letters live only on this device, locked and backed up to Solana. These 2 cube scrambles are the key.
        Keep them safe: with them you can get your letters back on a new phone.
      </p>
      <Scrambles />
      <section ref={restoreRef} className={styles.placeholder} aria-labelledby="restore-h">
        <h2 id="restore-h" className={styles.subheading}>
          Restore on a new phone
        </h2>
        <RestoreForm />
      </section>
    </>
  );
}

function Scrambles() {
  const [scrambles, setScrambles] = useState<[string, string] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function reveal() {
    setBusy(true);
    setError("");
    try {
      setScrambles(await keyToScrambles(await getOrCreateBoxKey()));
    } catch {
      setError("Couldn't get your key right now. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.placeholder} aria-labelledby="scrambles-h">
      <h2 id="scrambles-h" className={styles.subheading}>
        Show my backup scrambles
      </h2>
      <p className={styles.alert}>
        <strong>{WARNING}</strong>
      </p>
      {scrambles ? (
        <>
          {scrambles.map((moves, i) => (
            <div key={i} className={styles.field}>
              <h3 className={styles.label}>Scramble {i + 1}</h3>
              <p className={styles.scrambleBox}>{moves}</p>
            </div>
          ))}
          <button type="button" className={styles.secondaryButton} onClick={() => setScrambles(null)}>
            Hide scrambles
          </button>
        </>
      ) : (
        <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void reveal()}>
          {busy ? "Working it out…" : "Reveal"}
        </button>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          Error: {error}
        </p>
      )}
    </section>
  );
}

function RestoreForm() {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: "", error: false });

  function ask(event: FormEvent) {
    event.preventDefault();
    if (!a.trim() || !b.trim()) return setStatus({ text: "Please enter both scrambles.", error: true });
    setStatus({ text: "", error: false });
    dialogRef.current?.showModal();
  }

  async function confirm() {
    dialogRef.current?.close();
    setBusy(true);
    setStatus({ text: "Restoring your letters…", error: false });
    try {
      const n = countFiles(await restore([a.trim(), b.trim()]));
      setA("");
      setB("");
      scheduleSync();
      setStatus({ text: n === 1 ? "Restored 1 letter. It's on your home screen." : `Restored ${n} letters. They're on your home screen.`, error: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setStatus({
        text: isServiceError(err)
          ? "Couldn't reach the backup service. Check your connection and try again. If it keeps happening, backups may not be set up on this server yet."
          : /aren't on Solana yet/i.test(msg)
          ? "This phone has changes that aren't backed up yet. Wait for “Synced” in the top bar, then try again."
          : /No box on Solana/i.test(msg)
            ? "No backup found for those scrambles. Check each move."
            : "Those scrambles didn't open a backup. Check each move (for example R, U2, F') and try again.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p>Enter the 2 scrambles from your old phone.</p>
      <form className={styles.loginForm} onSubmit={ask} noValidate>
        <div className={styles.field}>
          <label htmlFor={`${id}-a`}>First scramble</label>
          <textarea id={`${id}-a`} rows={2} value={a} onChange={(e) => setA(e.target.value)} autoComplete="off" spellCheck={false} className={styles.scrambleInput} />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-b`}>Second scramble</label>
          <textarea id={`${id}-b`} rows={2} value={b} onChange={(e) => setB(e.target.value)} autoComplete="off" spellCheck={false} className={styles.scrambleInput} />
        </div>
        <button type="submit" className={styles.primaryButton} disabled={busy}>
          {busy ? "Restoring…" : "Restore my letters"}
        </button>
        {status.text && (
          <p role={status.error ? "alert" : "status"} className={status.error ? styles.error : styles.muted}>
            {status.error && "Error: "}
            {status.text}
          </p>
        )}
      </form>

      <dialog ref={dialogRef} className={styles.confirmDialog} aria-labelledby={`${id}-dh`}>
        <h2 id={`${id}-dh`} className={styles.subheading}>
          Replace this device&apos;s letters?
        </h2>
        <p>
          Restoring replaces this device&apos;s box with the one from your scrambles. Letters on this device that aren&apos;t
          in that backup will be gone.
        </p>
        <div className={styles.actionRow}>
          <button type="button" className={styles.primaryButton} onClick={() => void confirm()}>
            Yes, replace and restore
          </button>
          <button type="button" className={styles.secondaryButton} onClick={() => dialogRef.current?.close()} autoFocus>
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}
