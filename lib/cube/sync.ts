// Browser side of Solana sync. Talks only to our own /api routes; never sees the payer key.
// Unsynced rows are always the tail of the log (sync runs in seq order, one batch at a time),
// so local row i (in seq order) is entry i on chain.
// Offline queue: if Play can't reach the server (no internet), the rows stay unsynced and Play
// retries by itself (on the browser's "online" event and every retryMs). If the server answers
// with a Solana problem (5xx: timed out, low SOL), Play rejects with its message so the UI can
// show it, and still retries in the background.
import type { CubeLog } from "../db";
import { bytesToHex } from "./codec";
import type { BoxInfoResponse, BoxRestoreResponse, BoxSyncResponse } from "../solana/types";
import { MAX_SYNC_ENTRIES } from "../solana/types";
import type { FlushResult, SyncStatus } from "./types";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError((body as { error?: string }).error ?? `HTTP ${res.status}`, res.status);
  return body as T;
}

/** Can't reach our server at all (fetch throws TypeError): wait quietly. */
function isUnreachable(e: unknown): boolean {
  return e instanceof TypeError;
}

/** Our server answered but Solana failed (timed out, low SOL, RPC down): worth retrying later. */
function isSolanaDown(e: unknown): boolean {
  return e instanceof HttpError && e.status >= 500;
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function createSyncer(opts: {
  log: CubeLog;
  boxHash: Promise<Uint8Array>;
  fetch?: Fetch;
  baseUrl?: string;
  /** How often to retry while queued. Default 15 s. */
  retryMs?: number;
}) {
  const { log } = opts;
  const doFetch: Fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const base = opts.baseUrl ?? "";
  const retryMs = opts.retryMs ?? 15_000;
  const hashHex = opts.boxHash.then(bytesToHex);
  let lastSignature: string | null = null;
  let boxAddress: string | null = null;
  let running: Promise<FlushResult> | null = null;
  let queued = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function flush(): Promise<FlushResult> {
    const boxHash = await hashHex;
    const signatures: string[] = [];
    try {
      if (isOffline()) throw new TypeError("Offline");
      for (;;) {
        // One snapshot, so rows appended meanwhile can't skew `from` (they come after it anyway).
        const all = await log.all();
        const from = all.findIndex((e) => !e.synced);
        if (from === -1) break;
        const unsynced = all.slice(from);
        const chunk = unsynced.slice(0, MAX_SYNC_ENTRIES);
        const res = await json<BoxSyncResponse>(
          await doFetch(`${base}/api/sync`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ boxHash, from, entries: chunk.map(({ position, moves }) => ({ position, moves })) }),
          }),
        );
        boxAddress = res.boxAddress;
        signatures.push(...res.signatures);
        if (res.signatures.length) lastSignature = res.signatures.at(-1)!;
        const done = unsynced.slice(0, Math.max(0, res.count - from)).map((e) => e.seq);
        if (!done.length) throw new Error("Sync made no progress");
        await log.markSynced(done);
      }
    } catch (e) {
      if (!isUnreachable(e) && !isSolanaDown(e)) {
        // A real error: stop retrying (so `queued` never claims a retry that won't happen) and report it.
        queued = false;
        if (timer) clearTimeout(timer);
        timer = null;
        throw e;
      }
      queued = true;
      timer ??= setTimeout(() => {
        timer = null;
        if (queued) flushSync().catch((err) => console.warn("Background sync failed:", err));
      }, retryMs);
      if (isSolanaDown(e)) throw e; // the UI shows the server's message; the retry still runs
      return { signature: signatures.at(-1) ?? null, signatures, queued: true };
    }
    queued = false;
    if (timer) clearTimeout(timer);
    timer = null;
    return { signature: signatures.at(-1) ?? null, signatures, queued: false };
  }

  /** "Play": send every pending row to Solana. Concurrent calls share one run. */
  function flushSync(): Promise<FlushResult> {
    running ??= flush().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    flushSync,

    /** Call when the connection comes back: retries straight away if Play is waiting. */
    retryIfQueued(): void {
      if (queued) flushSync().catch(() => {});
    },

    async syncStatus(): Promise<SyncStatus> {
      const unsyncedCount = (await log.unsynced()).length;
      if (!isOffline()) {
        try {
          const info = await json<BoxInfoResponse>(await doFetch(`${base}/api/sync?boxHash=${await hashHex}`));
          boxAddress = info.boxAddress;
          lastSignature = info.lastSignature ?? lastSignature;
        } catch {
          // Unreachable: report what we last knew.
        }
      }
      return { boxAddress, lastSignature, unsyncedCount, queued };
    },

    /** Stop the retry timer (tests, or when the box is replaced by a restore). */
    stop(): void {
      if (timer) clearTimeout(timer);
      timer = null;
      queued = false;
    },
  };
}

/** Fetch a box's entries from Solana; null if there's no such box. */
export async function fetchBox(boxHash: Uint8Array, opts: { fetch?: Fetch; baseUrl?: string } = {}) {
  const doFetch: Fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const res = await doFetch(`${opts.baseUrl ?? ""}/api/restore?boxHash=${bytesToHex(boxHash)}`);
  if (res.status === 404) return null;
  return json<BoxRestoreResponse>(res);
}

export type Syncer = ReturnType<typeof createSyncer>;
