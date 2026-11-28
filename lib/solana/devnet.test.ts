// REAL devnet run: spends a little devnet SOL from SOLANA_PAYER_SECRET. Skipped unless SOLANA_IT=1.
//   SOLANA_IT=1 pnpm vitest run lib/solana/devnet.test.ts
// Goes through the real route handlers (no Next server needed).
import "fake-indexeddb/auto";
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { GET as restoreGET } from "../../app/api/restore/route";
import { GET as syncGET, POST as syncPOST } from "../../app/api/sync/route";
import { createBox } from "../cube/box";
import { restoreBox } from "../cube/restore";
import { keyToScrambles } from "../cube/scrambles";
import { createLocalSolver } from "../cube/solver";
import { createSyncer } from "../cube/sync";
import { openCubeLog } from "../db";
import { fixtureLetters } from "../fixtures";

// Any WebSocket (e.g. a signature subscription) fails the test: the sync path must be plain HTTP,
// because WebSockets don't connect on some networks. Set before web3.js loads (it picks
// globalThis.WebSocket at import time).
const sockets = vi.hoisted(() => {
  const opened: string[] = [];
  globalThis.WebSocket = class {
    constructor(url: string) {
      opened.push(url);
      throw new Error(`WebSocket opened: ${url}`);
    }
  } as unknown as typeof WebSocket;
  return opened;
});

const run = process.env.SOLANA_IT === "1";
if (run && existsSync(".env.local")) process.loadEnvFile(".env.local");

async function routes(url: string, init?: RequestInit): Promise<Response> {
  const req = new Request(new URL(url, "http://localhost"), init);
  const path = new URL(req.url).pathname;
  if (path === "/api/sync") return req.method === "POST" ? syncPOST(req) : syncGET(req);
  if (path === "/api/restore") return restoreGET(req);
  return new Response("not found", { status: 404 });
}

describe.runIf(run)("devnet", () => {
  it("file, move, Play, then restore from the two scrambles rebuilds the identical tree", async () => {
    const solver = createLocalSolver();
    const key = crypto.getRandomValues(new Uint8Array(16));
    const log = openCubeLog("devnet-a");
    const box = createBox({ key, log, solver });
    const syncer = createSyncer({ log, boxHash: box.keys.then((k) => k.boxHash), fetch: routes });

    // Three letters (~230 entries): past the ~150 where the old program ran out of heap.
    const [money, housing] = (await box.loadTree()).children;
    const { nodeId } = await box.fileLetter(fixtureLetters[0], money.id);
    await box.applyChange(nodeId, { type: "move", parentId: housing.id });
    await box.fileLetter(fixtureLetters[1], housing.id);
    await box.fileLetter(fixtureLetters[2], money.id);
    expect(await log.count()).toBeGreaterThan(200);

    const t = performance.now();
    const { signature } = await syncer.flushSync();
    const status = await syncer.syncStatus();
    console.log(`synced ${await log.count()} entries in ${((performance.now() - t) / 1000).toFixed(1)} s`);
    console.log(`box:  https://explorer.solana.com/address/${status.boxAddress}?cluster=devnet`);
    console.log(`last: https://explorer.solana.com/tx/${signature}?cluster=devnet`);
    expect(signature).toBeTruthy();
    expect(status.unsyncedCount).toBe(0);
    expect(sockets).toEqual([]);

    const pair = await keyToScrambles(key, solver);
    console.log(`scrambles: ${pair[0]}  |  ${pair[1]}`);
    const restored = await restoreBox({
      scrambles: pair,
      log: openCubeLog("devnet-b"),
      scratch: openCubeLog("devnet-scratch"),
      solver,
      fetch: routes,
    });
    expect(restored.tree).toEqual(await box.loadTree());
  }, 600_000);
});
