"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import LetterView from "@/components/LetterView";
import { loadLetters, type LoadedLetter } from "@/lib/letters";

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
      <LetterLoader />
    </Suspense>
  );
}

function LetterLoader() {
  // /letter?id=… is one static, precached page, so any saved letter opens offline.
  const id = useSearchParams().get("id");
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
        <p>
          <Link href="/">Back to my letters</Link>
        </p>
        <h1>Letter not found</h1>
        <p>
          <Link href="/scan">Scan a letter</Link>
        </p>
      </main>
    );
  }

  return <LetterView key={letter.record.id} record={letter.record} />;
}
