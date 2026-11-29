// Debounced sync to Solana after the user changes something, plus a tiny state for the top-bar
// indicator. Calls flushSync() and syncStatus() from lib/letters (the device's own box). User side only.

import { flushSync, onEntries, syncStatus } from "./letters";

export type SyncState = "synced" | "pending" | "syncing" | "offline" | "error";

const DEBOUNCE_MS = 2_000;
const EVENT = "cubicle:sync-state";

let state: SyncState = "synced";
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

function set(next: SyncState) {
  if (next === state) return;
  state = next;
  window.dispatchEvent(new Event(EVENT));
}

export function getSyncState(): SyncState {
  return state;
}

/** For useSyncExternalStore. Also refreshes from the box whenever new log entries arrive. */
export function subscribeSyncState(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  const refreshOnline = () => void refresh();
  window.addEventListener("online", refreshOnline);
  window.addEventListener("offline", refreshOnline);
  const stopEntries = onEntries(() => void refresh());
  void refresh();
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("online", refreshOnline);
    window.removeEventListener("offline", refreshOnline);
    stopEntries();
  };
}

/** Re-reads syncStatus() (unless a sync is running). */
export async function refresh(): Promise<void> {
  if (running) return;
  try {
    const status = await syncStatus();
    if (status.unsyncedCount === 0) set("synced");
    else if (!navigator.onLine || status.queued) set("offline");
    else if (state !== "error") set("pending");
  } catch {
    set("error");
  }
}

/** Call after any change (fileLetter, applyChange): syncs once things have been quiet for 2 seconds. */
export function scheduleSync(): void {
  if (timer) clearTimeout(timer);
  set(navigator.onLine ? "pending" : "offline");
  timer = setTimeout(() => {
    timer = null;
    void runSync();
  }, DEBOUNCE_MS);
}

async function runSync() {
  if (running) return scheduleSync();
  running = true;
  set(navigator.onLine ? "syncing" : "offline");
  try {
    const result = await flushSync();
    running = false;
    if (result.queued) set("offline");
    else await refresh();
  } catch {
    // flushSync rejects when Solana fails; the box keeps retrying in the background.
    running = false;
    set("error");
  }
}
