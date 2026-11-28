// The only database: an append-only log of cube moves (IndexedDB via Dexie). Owner: Chris.
// Rows never change except `synced` (0 -> 1). IndexedDB can't index booleans, so synced is 0 | 1 here.
import Dexie, { type EntityTable } from "dexie";
import type { Entry } from "./cube/types";

interface Row {
  seq: number;
  position: number;
  moves: string;
  synced: 0 | 1;
}

const toEntry = (r: Row): Entry => ({ seq: r.seq, position: r.position, moves: r.moves, synced: r.synced === 1 });

export interface CubeLog {
  append(rows: { position: number; moves: string }[]): Promise<Entry[]>;
  markSynced(seqs: number[]): Promise<Entry[]>;
  all(): Promise<Entry[]>;
  since(seq: number): Promise<Entry[]>;
  forPosition(position: number): Promise<Entry[]>;
  unsynced(): Promise<Entry[]>;
  /** Highest position written so far, or -1 if empty. */
  maxPosition(): Promise<number>;
  count(): Promise<number>;
  clear(): Promise<void>;
  /** Restore: wipe the log and refill it with rows already on Solana (synced). */
  replaceWithSynced(rows: { position: number; moves: string }[]): Promise<Entry[]>;
  /** Fires with the new or newly-synced rows. Returns unsubscribe. */
  onEntries(callback: (entries: Entry[]) => void): () => void;
}

export function openCubeLog(name = "cubicle"): CubeLog {
  const db = new Dexie(name) as Dexie & { cubeLog: EntityTable<Row, "seq"> };
  db.version(1).stores({ cubeLog: "++seq, position, synced" });

  const listeners = new Set<(entries: Entry[]) => void>();
  const emit = (entries: Entry[]) => {
    if (entries.length) for (const cb of listeners) cb(entries);
  };

  return {
    async append(rows) {
      const toAdd = rows.map((r) => ({ position: r.position, moves: r.moves, synced: 0 as const }));
      const seqs = await db.cubeLog.bulkAdd(toAdd, { allKeys: true });
      const entries = toAdd.map((r, i) => toEntry({ ...r, seq: seqs[i] }));
      emit(entries);
      return entries;
    },
    async markSynced(seqs) {
      const rows = await db.transaction("rw", db.cubeLog, async () => {
        const found = (await db.cubeLog.bulkGet(seqs)).filter((r): r is Row => !!r && r.synced === 0);
        for (const r of found) r.synced = 1;
        await db.cubeLog.bulkPut(found);
        return found;
      });
      const entries = rows.map(toEntry);
      emit(entries);
      return entries;
    },
    async all() {
      return (await db.cubeLog.orderBy("seq").toArray()).map(toEntry);
    },
    async since(seq) {
      return (await db.cubeLog.where("seq").above(seq).toArray()).map(toEntry);
    },
    async forPosition(position) {
      return (await db.cubeLog.where("position").equals(position).sortBy("seq")).map(toEntry);
    },
    async unsynced() {
      return (await db.cubeLog.where("synced").equals(0).sortBy("seq")).map(toEntry);
    },
    async maxPosition() {
      const last = await db.cubeLog.orderBy("position").last();
      return last ? last.position : -1;
    },
    count() {
      return db.cubeLog.count();
    },
    async clear() {
      await db.cubeLog.clear();
    },
    async replaceWithSynced(rows) {
      const toAdd = rows.map((r) => ({ position: r.position, moves: r.moves, synced: 1 as const }));
      const seqs = await db.transaction("rw", db.cubeLog, async () => {
        await db.cubeLog.clear();
        return db.cubeLog.bulkAdd(toAdd, { allKeys: true });
      });
      const entries = toAdd.map((r, i) => toEntry({ ...r, seq: seqs[i] }));
      emit(entries);
      return entries;
    },
    onEntries(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
  };
}

/**
 * The same log held in memory only (nothing on disk). Used to open someone else's backup on a
 * carer's browser, and to check a download before a restore replaces the real log.
 */
export function openMemoryLog(): CubeLog {
  let rows: Row[] = [];
  let nextSeq = 1;
  const listeners = new Set<(entries: Entry[]) => void>();
  const emit = (entries: Entry[]) => {
    if (entries.length) for (const cb of listeners) cb(entries);
  };
  const add = (list: { position: number; moves: string }[], synced: 0 | 1) => {
    const added = list.map((r) => ({ seq: nextSeq++, position: r.position, moves: r.moves, synced }));
    rows.push(...added);
    return added.map(toEntry);
  };

  return {
    async append(list) {
      const entries = add(list, 0);
      emit(entries);
      return entries;
    },
    async markSynced(seqs) {
      const wanted = new Set(seqs);
      const found = rows.filter((r) => wanted.has(r.seq) && r.synced === 0);
      for (const r of found) r.synced = 1;
      const entries = found.map(toEntry);
      emit(entries);
      return entries;
    },
    async all() {
      return rows.map(toEntry);
    },
    async since(seq) {
      return rows.filter((r) => r.seq > seq).map(toEntry);
    },
    async forPosition(position) {
      return rows.filter((r) => r.position === position).map(toEntry);
    },
    async unsynced() {
      return rows.filter((r) => r.synced === 0).map(toEntry);
    },
    async maxPosition() {
      return rows.reduce((max, r) => Math.max(max, r.position), -1);
    },
    async count() {
      return rows.length;
    },
    async clear() {
      rows = [];
    },
    async replaceWithSynced(list) {
      rows = [];
      const entries = add(list, 1);
      emit(entries);
      return entries;
    },
    onEntries(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
  };
}
