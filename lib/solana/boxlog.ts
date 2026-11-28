// SERVER ONLY (uses SOLANA_PAYER_SECRET). Talks to the box_log program on devnet.
// The "server-only" import makes the build fail if browser code ever imports this file.
import "server-only";
// Instructions are built by hand: Anchor discriminator (sha256("global:<name>")[0..8]) + Borsh args.
// Layout must match anchor/programs/box_log/src/lib.rs.
import { createHash } from "node:crypto";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import type { BoxEntry } from "./types";

/** Bytes of entries per append, keeping each transaction under ~900 bytes. */
export const MAX_APPEND_ENTRY_BYTES = 560;

const disc = (s: string) => createHash("sha256").update(s).digest().subarray(0, 8);
const INIT_BOX = disc("global:init_box");
const APPEND = disc("global:append");
const BOX_LOG_ACCOUNT = disc("account:BoxLog");

export class SyncConflictError extends Error {
  name = "SyncConflictError";
}

export class SolanaTimeoutError extends Error {
  name = "SolanaTimeoutError";
}

export class LowBalanceError extends Error {
  name = "LowBalanceError";
}

/** Hard limit for one /api/sync request. */
const SYNC_DEADLINE_MS = 25_000;
/** Don't start another transaction with less time than this left; the browser sends the rest next. */
const MIN_TIME_PER_TX_MS = 8_000;
/** Below this the payer can't pay rent as the box grows. */
const MIN_PAYER_LAMPORTS = 10_000_000; // 0.01 SOL

// ---------- encoding (pure) ----------

export function encodeInitBox(boxHash: Uint8Array): Buffer {
  return Buffer.concat([INIT_BOX, Buffer.from(boxHash)]);
}

function entryBytes(e: BoxEntry): Buffer {
  const moves = Buffer.from(e.moves, "ascii");
  const b = Buffer.alloc(2 + 4 + moves.length);
  b.writeUInt16LE(e.position, 0);
  b.writeUInt32LE(moves.length, 2);
  moves.copy(b, 6);
  return b;
}

export function encodeAppend(boxHash: Uint8Array, expectedCount: number, entries: BoxEntry[]): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(expectedCount, 0);
  head.writeUInt32LE(entries.length, 4);
  return Buffer.concat([APPEND, Buffer.from(boxHash), head, ...entries.map(entryBytes)]);
}

/** Split entries into appends of at most MAX_APPEND_ENTRY_BYTES each. */
export function batches(entries: BoxEntry[], maxBytes = MAX_APPEND_ENTRY_BYTES): BoxEntry[][] {
  const out: BoxEntry[][] = [];
  let current: BoxEntry[] = [];
  let size = 0;
  for (const e of entries) {
    const n = 6 + e.moves.length;
    if (current.length && size + n > maxBytes) {
      out.push(current);
      current = [];
      size = 0;
    }
    current.push(e);
    size += n;
  }
  if (current.length) out.push(current);
  return out;
}

export interface DecodedBoxLog {
  authority: PublicKey;
  boxHash: Uint8Array;
  count: number;
  entries: BoxEntry[];
}

export function decodeBoxLog(data: Uint8Array): DecodedBoxLog {
  const b = Buffer.from(data);
  if (!b.subarray(0, 8).equals(BOX_LOG_ACCOUNT)) throw new Error("Not a BoxLog account");
  const count = b.readUInt32LE(72);
  const len = b.readUInt32LE(76);
  const entries: BoxEntry[] = [];
  for (let p = 80; p < 80 + len; ) {
    const position = b.readUInt16LE(p);
    const n = b[p + 2];
    entries.push({ position, moves: b.toString("ascii", p + 3, p + 3 + n) });
    p += 3 + n;
  }
  if (entries.length !== count) throw new Error("BoxLog count doesn't match its entries");
  return { authority: new PublicKey(b.subarray(8, 40)), boxHash: new Uint8Array(b.subarray(40, 72)), count, entries };
}

// ---------- chain access ----------

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

let conn: Connection | null = null;
let payerP: Promise<Keypair> | null = null;

function connection(): Connection {
  conn ??= new Connection(process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com", "confirmed");
  return conn;
}

function payer(): Promise<Keypair> {
  payerP ??= Keypair.fromSecretKey(Uint8Array.from(JSON.parse(env("SOLANA_PAYER_SECRET"))));
  return payerP;
}

function programId(): PublicKey {
  return new PublicKey(env("PROGRAM_ID"));
}

export async function boxAddress(boxHash: Uint8Array): Promise<PublicKey> {
  const [address] = await PublicKey.findProgramAddress([Buffer.from("box"), Buffer.from(boxHash)], programId());
  return address;
}

export async function readBox(boxHash: Uint8Array): Promise<{ address: PublicKey; log: DecodedBoxLog | null }> {
  const address = await boxAddress(boxHash);
  const info = await connection().getAccountInfo(address);
  return { address, log: info ? decodeBoxLog(info.data) : null };
}

export async function lastSignature(address: PublicKey): Promise<string | null> {
  const [latest] = await connection().getSignaturesForAddress(address, { limit: 1 });
  return latest?.signature ?? null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Send over HTTP, then confirm by polling every second. (sendAndConfirmTransaction confirms through a
 * WebSocket subscription, which hangs forever on networks where the WebSocket can't connect.)
 */
async function send(ix: TransactionInstruction, deadline: number): Promise<string> {
  const c = connection();
  const tx = new Transaction().add(ix);
  let signature: string;
  try {
    signature = await c.sendTransaction(tx, [await payer()]); // sets recentBlockhash + lastValidBlockHeight
  } catch (e) {
    if (/insufficient (funds|lamports)/i.test(String(e))) throw await lowBalance();
    throw e;
  }
  const lastValid = BigInt(tx.lastValidBlockHeight!);
  while (Date.now() < deadline) {
    const [status] = (await c.getSignatureStatuses([signature])).value;
    if (status?.err) throw new Error(`Transaction ${signature} failed: ${JSON.stringify(status.err, (_, v) => (typeof v === "bigint" ? String(v) : v))}`);
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return signature;
    if ((await c.getBlockHeight("confirmed")) > lastValid) break; // expired: it can't land any more
    await sleep(1000);
  }
  // Safe to retry: the next sync reads the chain's count and skips entries that did land.
  throw new SolanaTimeoutError("Solana confirmation timed out");
}

async function lowBalance(): Promise<LowBalanceError> {
  const p = await payer();
  const sol = Number(await connection().getBalance(p.publicKey)) / LAMPORTS_PER_SOL;
  return new LowBalanceError(`The payer wallet is low on devnet SOL (${sol.toFixed(4)} SOL left). Top up ${p.publicKey.toBase58()}.`);
}

// One sync per box at a time on this server, so expected_count never races itself.
const locks = new Map<string, Promise<unknown>>();

/**
 * Make sure entries[i] is on chain at index from + i. Entries already there (from an earlier
 * sync whose reply was lost) are skipped. Returns the new on-chain count.
 */
export function syncBox(boxHash: Uint8Array, from: number, entries: BoxEntry[]) {
  const key = Buffer.from(boxHash).toString("hex");
  const run = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const deadline = Date.now() + SYNC_DEADLINE_MS;
    const { address, log } = await readBox(boxHash);
    const signatures: string[] = [];
    const p = await payer();
    const accounts = [
      { pubkey: address, isSigner: false, isWritable: true },
      { pubkey: p.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ];

    let count = log?.count ?? 0;
    if (from > count) throw new SyncConflictError(`Chain has ${count} entries but this batch starts at ${from}`);
    const todo = entries.slice(count - from);
    if (!log || todo.length) {
      if (Number(await connection().getBalance(p.publicKey)) < MIN_PAYER_LAMPORTS) throw await lowBalance();
    }
    if (!log) signatures.push(await send(new TransactionInstruction({ programId: programId(), keys: accounts, data: encodeInitBox(boxHash) }), deadline));

    const start = count;
    for (const batch of batches(todo)) {
      // Out of time: return what's done (at least one batch); flushSync sends the rest in its next request.
      if (count > start && deadline - Date.now() < MIN_TIME_PER_TX_MS) break;
      const data = encodeAppend(boxHash, count, batch);
      signatures.push(await send(new TransactionInstruction({ programId: programId(), keys: accounts, data }), deadline));
      count += batch.length;
    }
    return { boxAddress: address.toBase58(), count, signatures };
  });
  locks.set(key, run);
  return run;
}
