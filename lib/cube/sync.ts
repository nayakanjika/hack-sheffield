// Browser side of Solana sync. Talks only to our own /api routes; never sees the payer key.
// Unsynced rows are always the tail of the log (sync runs in seq order, one batch at a time),
// so local row i (in seq order) is entry i on chain.
import type { CubeLog } from "../db";
import { bytesToHex } from "./codec";
import type { BoxInfoResponse, BoxRestoreResponse, BoxSyncResponse } from "../solana/types";
import { MAX_SYNC_ENTRIES } from "../solana/types";
import type { SyncStatus } from "./types";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body as T;
}

export function createSyncer(opts: { log: CubeLog; boxHash: Promise<Uint8Array>; fetch?: Fetch; baseUrl?: string }) {
  const { log } = opts;
  const doFetch: Fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const base = opts.baseUrl ?? "";
  const hashHex = opts.boxHash.then(bytesToHex);
  let lastSignature: string | null = null;
  let boxAddress: string | null = null;
  let running: Promise<{ signature: string | null }> | null = null;

  async function flush(): Promise<{ signature: string | null }> {
    const boxHash = await hashHex;
    let signature: string | null = null;
    for (;;) {
      const unsynced = await log.unsynced();
      if (!unsynced.length) break;
      const from = (await log.count()) - unsynced.length;
      const chunk = unsynced.slice(0, MAX_SYNC_ENTRIES);
      const res = await json<BoxSyncResponse>(
        await doFetch(`${base}/api/sync`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ boxHash, from, entries: chunk.map(({ position, moves }) => ({ position, moves })) }),
        }),
      );
      boxAddress = res.boxAddress;
      if (res.signatures.length) signature = lastSignature = res.signatures.at(-1)!;
      const done = unsynced.slice(0, Math.max(0, res.count - from)).map((e) => e.seq);
      if (!done.length) throw new Error("Sync made no progress");
      await log.markSynced(done);
    }
    return { signature };
  }

  return {
    /** "Play": send every pending row to Solana. Concurrent calls share one run. */
    flushSync(): Promise<{ signature: string | null }> {
      running ??= flush().finally(() => {
        running = null;
      });
      return running;
    },

    async syncStatus(): Promise<SyncStatus> {
      const unsyncedCount = (await log.unsynced()).length;
      try {
        const info = await json<BoxInfoResponse>(await doFetch(`${base}/api/sync?boxHash=${await hashHex}`));
        boxAddress = info.boxAddress;
        lastSignature = info.lastSignature ?? lastSignature;
      } catch {
        // Offline: report what we last knew.
      }
      return { boxAddress, lastSignature, unsyncedCount };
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
