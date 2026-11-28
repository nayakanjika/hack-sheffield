"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { getOrCreateBoxKey, keyToScrambles, restore, type TreeNode } from "@/lib/letters";

const countFiles = (node: TreeNode): number =>
  node.kind === "file" ? 1 : node.children.reduce((sum, c) => sum + countFiles(c), 0);

export default function BackupPage() {
  return (
    <Suspense fallback={<main />}>
      <Backup />
    </Suspense>
  );
}

function Backup() {
  const restoreOnly = useSearchParams().get("mode") === "restore";
  return (
    <main>
      <p>
        <Link href="/settings">Back to settings</Link>
      </p>
      {restoreOnly ? (
        <>
          <h1>Restore from backup</h1>
          <RestoreForm />
        </>
      ) : (
        <>
          <h1>Back up your box key</h1>
          <KeyCubes />
          <section aria-labelledby="restore-heading">
            <h2 id="restore-heading">Restore from backup</h2>
            <RestoreForm />
          </section>
        </>
      )}
    </main>
  );
}

function KeyCubes() {
  const [scrambles, setScrambles] = useState<[string, string] | null | undefined>(undefined);
  useEffect(() => {
    getOrCreateBoxKey()
      .then(keyToScrambles)
      .then(setScrambles, () => setScrambles(null));
  }, []);

  if (scrambles === undefined) return <p>Getting your key…</p>;
  if (scrambles === null) return <p>Your key isn&apos;t available yet.</p>;
  return (
    <section aria-labelledby="key-heading">
      <h2 id="key-heading">Your key</h2>
      <p>Scramble two cubes with these moves and keep them safe. Anyone with them can open your letters.</p>
      {scrambles.map((moves, i) => (
        <div key={i}>
          <h3>Key cube {i + 1}</h3>
          <p className="key-moves">{moves}</p>
        </div>
      ))}
    </section>
  );
}

function RestoreForm() {
  const [moves1, setMoves1] = useState("");
  const [moves2, setMoves2] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setStatus("Restoring your letters…");
    try {
      const tree = await restore([moves1.trim(), moves2.trim()]);
      const n = countFiles(tree);
      setStatus(n === 1 ? "Restored 1 letter." : `Restored ${n} letters.`);
    } catch (err) {
      setStatus("");
      setError(
        String(err).includes("isn't built yet")
          ? "Restore isn't available yet."
          : "Sorry, those moves didn't open your letters. Check them and try again.",
      );
    }
  }

  return (
    <form className="restore-form" onSubmit={submit}>
      <label htmlFor="key1">Key cube 1 moves</label>
      <textarea id="key1" rows={3} value={moves1} onChange={(e) => setMoves1(e.target.value)} />
      <label htmlFor="key2">Key cube 2 moves</label>
      <textarea id="key2" rows={3} value={moves2} onChange={(e) => setMoves2(e.target.value)} />
      <button type="submit">Restore my letters</button>
      <p className="status" aria-live="polite">
        {status}
      </p>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
    </form>
  );
}
