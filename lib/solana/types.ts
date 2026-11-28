// API shapes for /api/sync and /api/restore. Owner: Chris. Safe to import in the browser.
// (These replace the old facelet-based SyncRequest/RestoreResponse in lib/types.ts.)

export interface BoxEntry {
  position: number;
  moves: string;
}

/** POST /api/sync. `from` = how many of this box's entries come before entries[0] (its index on chain). */
export interface BoxSyncRequest {
  boxHash: string; // 64 hex
  from: number;
  entries: BoxEntry[];
}

export interface BoxSyncResponse {
  boxAddress: string;
  /** Entries now on chain. Local rows with index < count are synced. */
  count: number;
  signatures: string[];
}

/** GET /api/sync?boxHash=... */
export interface BoxInfoResponse {
  boxAddress: string;
  count: number;
  lastSignature: string | null;
}

/** GET /api/restore?boxHash=... (404 if the box isn't on chain). */
export interface BoxRestoreResponse {
  boxAddress: string;
  entries: BoxEntry[];
}

const CLUSTER = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";

/** Solana explorer link for one sync transaction (from flushSync's signatures). */
export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;
}

/** Solana explorer link for a box account (syncStatus().boxAddress). */
export function explorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;
}

export const MAX_SYNC_ENTRIES = 200;
export const MOVES_PATTERN = /^[UDFRLB2' ]{0,255}$/;
export const BOX_HASH_PATTERN = /^[0-9a-f]{64}$/;

export function isBoxEntry(e: unknown): e is BoxEntry {
  const x = e as BoxEntry;
  return (
    !!x &&
    Number.isInteger(x.position) &&
    x.position >= 0 &&
    x.position <= 0xffff &&
    typeof x.moves === "string" &&
    MOVES_PATTERN.test(x.moves)
  );
}
