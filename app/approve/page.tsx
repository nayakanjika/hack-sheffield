"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Proposal } from "@/lib/types";

// Placeholder until the real Approve screen lands.

const PENDING_KEY = "cubicle.pending";

interface Pending {
  runId: string;
  proposal: Proposal;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readRaw(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): Pending | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Pending;
    return value?.proposal ? value : null;
  } catch {
    return null;
  }
}

export default function ApprovePage() {
  // undefined on the server, so we don't flash "nothing pending" before hydration.
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, readRaw, () => undefined);
  const pending = raw === undefined ? undefined : parse(raw);

  return (
    <main>
      <h1>Check your letter</h1>
      {pending === undefined ? null : pending ? (
        <p>
          From: <strong>{pending.proposal.sender}</strong>
        </p>
      ) : (
        <>
          <p>There&apos;s no letter waiting to be checked.</p>
          <p>
            <Link href="/scan">Scan a letter</Link>
          </p>
        </>
      )}
    </main>
  );
}
