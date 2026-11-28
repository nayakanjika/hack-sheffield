"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { loadLetters, type LoadedLetter } from "@/lib/letters";

// Placeholder until the real Letter view lands. Letter text is rendered as plain text only.

function Opening() {
  return (
    <main>
      <p aria-live="polite">Opening your letter…</p>
    </main>
  );
}

export default function LetterPage() {
  return (
    <Suspense fallback={<Opening />}>
      <LetterView />
    </Suspense>
  );
}

function LetterView() {
  const { id } = useParams<{ id: string }>();
  const [letter, setLetter] = useState<LoadedLetter | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    loadLetters().then((letters) => {
      if (active) setLetter(letters.find((l) => l.record.id === id) ?? null);
    });
    return () => {
      active = false;
    };
  }, [id]);

  if (letter === undefined) return <Opening />;

  if (letter === null) {
    return (
      <main>
        <h1>Letter not found</h1>
        <p>
          <Link href="/scan">Scan a letter</Link>
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>{letter.record.sender}</h1>
      <p className="success">Filed.</p>
      <p>{letter.record.summary}</p>
    </main>
  );
}
