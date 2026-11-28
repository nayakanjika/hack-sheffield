// Temporary stubs until lib/cube lands; swap the bodies, keep the signatures.
//
// This is the ONE place the UI talks to Person 3's code (lib/cube, lib/db.ts).
// Screens must import from here, never from lib/cube directly.

import { fixtureLetters } from "@/lib/fixtures";
import type { DrawerKey, LetterRecord } from "@/lib/types";

/** How a letter is kept on this device (the shared types no longer define it). */
export interface StoredLetter {
  id: string;
  cubes: string[]; // 54-char facelet strings: header cube, data cubes, checksum cube
  createdAt: string;
  syncedAt: string | null; // null = not yet on Solana
}

const FAKE_LETTERS_KEY = "cubicle.fakeLetters";
const PENDING_CHANGES_KEY = "cubicle.pendingChanges";

export interface LoadedLetter {
  record: LetterRecord;
  stored: StoredLetter;
}

export type LetterChange =
  | { kind: "todoDone"; index: number; done: boolean }
  | { kind: "moveDrawer"; drawer: DrawerKey }
  | { kind: "markRead" }
  | { kind: "archive" };

export interface PendingChange {
  letterId: string;
  change: LetterChange;
  queuedAt: string;
}

function readArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeArray<T>(key: string, value: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable; the stub just drops it.
  }
}

/** Encodes an approved letter and files it. Stub: saves to localStorage. */
export async function fileLetter(record: LetterRecord): Promise<void> {
  const letters = readArray<LetterRecord>(FAKE_LETTERS_KEY).filter((l) => l.id !== record.id);
  letters.push(record);
  writeArray(FAKE_LETTERS_KEY, letters);
}

/** Every filed letter, decoded. Stub: fixtures plus anything filed locally. */
export async function loadLetters(): Promise<LoadedLetter[]> {
  const records = [...fixtureLetters, ...readArray<LetterRecord>(FAKE_LETTERS_KEY)];
  return records.map((record) => ({
    record,
    stored: {
      id: record.id,
      cubes: [],
      createdAt: record.createdAt,
      syncedAt: null,
    },
  }));
}

/** Syncs letters not yet on Solana. Temporary stub until lib/cube lands; keep the signature. */
export async function flushSync(): Promise<void> {}

/**
 * Applies a user action (ticking a to-do, moving drawer, marking read, archiving) to a letter.
 * Real name to be confirmed with Chris (Person 3). The real version turns the change into
 * cube twists; it does not animate straight away. The UI shows a "Change ready" badge plus a
 * Play button, and the cube wall animates when Play is pressed.
 * Stub: just queues the change in localStorage.
 */
export async function applyChange(letterId: string, change: LetterChange): Promise<void> {
  const pending = readArray<PendingChange>(PENDING_CHANGES_KEY);
  pending.push({ letterId, change, queuedAt: new Date().toISOString() });
  writeArray(PENDING_CHANGES_KEY, pending);
}
