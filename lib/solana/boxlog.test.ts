import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { batches, decodeBoxLog, encodeAppend, MAX_APPEND_ENTRY_BYTES } from "./boxlog";
import type { BoxEntry } from "./types";
import { createHash } from "node:crypto";

const hash = new Uint8Array(32).fill(7);
const longest = "R U2 F' L D2 B R' U F2 D' L2 B' U R2 F D L' B2 R U' F2 D"; // 22 moves + 1

function fakeAccount(entries: BoxEntry[]): Uint8Array {
  const body = Buffer.concat(
    entries.map((e) => {
      const b = Buffer.alloc(3 + e.moves.length);
      b.writeUInt16LE(e.position, 0);
      b[2] = e.moves.length;
      b.write(e.moves, 3, "ascii");
      return b;
    }),
  );
  const head = Buffer.alloc(80);
  createHash("sha256").update("account:BoxLog").digest().copy(head, 0, 0, 8);
  Buffer.from(hash).copy(head, 40);
  head.writeUInt32LE(entries.length, 72);
  head.writeUInt32LE(body.length, 76);
  return new Uint8Array(Buffer.concat([head, body]));
}

describe("box_log encoding", () => {
  it("decodes the account layout from lib.rs", () => {
    const entries = [
      { position: 0, moves: "R U2 F'" },
      { position: 65535, moves: "" },
      { position: 300, moves: longest },
    ];
    const log = decodeBoxLog(fakeAccount(entries));
    expect(log.count).toBe(3);
    expect(log.entries).toEqual(entries);
    expect(log.boxHash).toEqual(hash);
  });

  it("rejects other accounts", () => {
    const data = fakeAccount([]);
    data[0] ^= 1;
    expect(() => decodeBoxLog(data)).toThrow(/Not a BoxLog/);
  });

  it("encodes append args as Borsh", () => {
    const data = encodeAppend(hash, 5, [{ position: 258, moves: "R2" }]);
    expect(data.subarray(0, 8)).toEqual(createHash("sha256").update("global:append").digest().subarray(0, 8));
    expect(data.subarray(8, 40)).toEqual(Buffer.from(hash));
    expect([...data.subarray(40)]).toEqual([5, 0, 0, 0, 1, 0, 0, 0, 2, 1, 2, 0, 0, 0, 0x52, 0x32]);
  });

  it("batches keep every transaction under 900 bytes", () => {
    const entries = Array.from({ length: 120 }, (_, i) => ({ position: i, moves: longest }));
    const groups = batches(entries);
    expect(groups.flat()).toEqual(entries);
    const program = new PublicKey("2fcTBQbRMurzeYLBgB7yLk4YFLLzNSLUsabrpWGoyuzo");
    const payer = new PublicKey("G8bcRGvmXB4isTPS14ks35KWKjtdp4K7MnwJ35QymY7G");
    let count = 0;
    for (const g of groups) {
      expect(g.reduce((s, e) => s + 6 + e.moves.length, 0)).toBeLessThanOrEqual(MAX_APPEND_ENTRY_BYTES);
      const tx = new Transaction().add(
        new TransactionInstruction({
          programId: program,
          keys: [
            { pubkey: new PublicKey(new Uint8Array(32).fill(1)), isSigner: false, isWritable: true },
            { pubkey: payer, isSigner: true, isWritable: true },
            { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          ],
          data: encodeAppend(hash, count, g),
        }),
      );
      tx.feePayer = payer;
      tx.recentBlockhash = "11111111111111111111111111111111" as NonNullable<Transaction["recentBlockhash"]>;
      const size = 1 + 64 + tx.serializeMessage().length; // one signature
      expect(size).toBeLessThan(900);
      count += g.length;
    }
  });
});
