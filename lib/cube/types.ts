// Contract with Freya (warehouse visuals). Owner: Chris (Person 3).
// Change a type here only after telling Chris, so he can tell Freya.
import type { LetterRecord } from "../types";

export type Role = "header" | "status" | "data" | "checksum";

/** One row of the CubeLog. A cube's state = replay all its moves, in seq order, from solved. */
export interface Entry {
  seq: number;
  position: number;
  /** Space-separated moves, e.g. "R U2 F'". Empty string = no change. */
  moves: string;
  synced: boolean;
}

/** Decoded status cube of a file. */
export interface FileStatus {
  read: boolean;
  archived: boolean;
  /** One per to-do in record.todos, same order. */
  todosDone: boolean[];
}

export interface TreeNode {
  /** Position of the node's header cube. Root = 0. */
  id: number;
  kind: "folder" | "file";
  name: string;
  /** Root's parentId is 0 (itself). */
  parentId: number;
  ownCubes: number;
  totalCubes: number;
  cubes: { position: number; role: Role }[];
  /** Files only, decrypted. */
  record?: LetterRecord;
  /** Files only. */
  status?: FileStatus;
  children: TreeNode[];
}

export type Change =
  | { type: "move"; parentId: number }
  | { type: "rename"; name: string }
  | { type: "todo"; index: number; done: boolean }
  | { type: "read" }
  | { type: "archive" }
  | { type: "delete" };

export interface SyncStatus {
  boxAddress: string | null;
  lastSignature: string | null;
  unsyncedCount: number;
  /** Play was pressed but we're offline (or Solana failed): changes are waiting and will retry. */
  queued: boolean;
}

/**
 * What Play (flushSync) returns. Offline, it queues instead of rejecting. If Solana fails (timed out,
 * low SOL) it rejects with a message to show, and still retries in the background.
 */
export interface FlushResult {
  /** Last transaction of this sync, or null if nothing was sent. */
  signature: string | null;
  /** Every transaction of this sync, in order (one sync can need several). */
  signatures: string[];
  /** True if some changes are still waiting (offline); they retry by themselves. */
  queued: boolean;
}

/** Raw cube state as cubejs stores it. Centres are always [0..5] here. */
export interface CubeState {
  center: number[];
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}
