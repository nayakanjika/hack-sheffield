// The scan result waiting for the user to check it, kept in sessionStorage between Scan and Approve.

import type { Proposal } from "@/lib/types";

export const PENDING_KEY = "cubicle.pending";

export interface Pending {
  runId: string;
  proposal: Proposal;
}

export function savePending(pending: Pending): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

export function clearPending(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

export function readPendingRaw(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

export function parsePending(raw: string | null): Pending | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Pending;
    return typeof value?.runId === "string" && value.proposal ? value : null;
  } catch {
    return null;
  }
}
