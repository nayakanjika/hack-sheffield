// The scan result waiting for the user to check it, kept in sessionStorage between Scan and Approve.

import type { Proposal } from "@/lib/types";

export const PENDING_KEY = "cubicle.pending";

export interface Pending {
  runId: string;
  proposal: Proposal;
  /** Where the approve screen goes afterwards (e.g. "/home"). Same-site paths only. */
  returnTo?: string;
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

// Letters scanned from the offline queue, waiting to be checked (localStorage, so they survive a restart).
const READY_KEY = "cubicle.ready";
export const READY_EVENT = "cubicle:ready";

export function readReady(): Pending[] {
  try {
    return JSON.parse(localStorage.getItem(READY_KEY) ?? "[]") as Pending[];
  } catch {
    return [];
  }
}

export function saveReady(list: Pending[]): void {
  localStorage.setItem(READY_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(READY_EVENT));
}

/** Removes the first ready item with this runId (after it is filed or cancelled). */
export function removeReady(runId: string): void {
  const list = readReady();
  const index = list.findIndex((item) => item.runId === runId);
  if (index >= 0) {
    list.splice(index, 1);
    saveReady(list);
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
