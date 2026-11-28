// Sync and restore against an in-memory chain that follows the box_log rules.
// The real devnet run is lib/solana/devnet.test.ts (SOLANA_IT=1).
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openCubeLog } from "../db";
import { fixtureLetters } from "../fixtures";
import type { BoxEntry } from "../solana/types";
import { createBox, seedCubeCount } from "./box";
import { BadScramblesError, openBackup, restoreBox } from "./restore";
import { keyToScrambles } from "./scrambles";
import { createLocalSolver } from "./solver";
import { createSyncer } from "./sync";

const solver = createLocalSolver();
let n = 0;

/**
 * Fake /api/sync + /api/restore. `dropReplies` loses the next N POST replies after writing;
 * `offline` makes fetch fail like a dropped connection; `serverDown` answers 502; `badRequest` 400.
 */
function fakeChain() {
  const boxes = new Map<string, BoxEntry[]>();
  const state = { dropReplies: 0, posts: 0, offline: false, serverDown: false, badRequest: false, splitReplies: false };
  const fetch = async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://local");
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (state.offline) throw new TypeError("Failed to fetch");
    if (state.serverDown) return json({ error: "Solana confirmation timed out" }, 504);
    if (state.badRequest) return json({ error: "bad request" }, 400);
    if (u.pathname === "/api/sync" && init?.method === "POST") {
      state.posts++;
      const { boxHash, from, entries } = JSON.parse(String(init.body));
      const chain = boxes.get(boxHash) ?? boxes.set(boxHash, []).get(boxHash)!;
      if (from > chain.length) return json({ error: "conflict" }, 409);
      const start = chain.length;
      chain.push(...entries.slice(chain.length - from));
      if (state.dropReplies > 0) {
        state.dropReplies--;
        throw new TypeError("Failed to fetch");
      }
      const signatures = state.splitReplies
        ? Array.from({ length: chain.length - start }, (_, i) => `sig${start + i + 1}`)
        : [`sig${chain.length}`];
      return json({ boxAddress: "FakeBox", count: chain.length, signatures });
    }
    if (u.pathname === "/api/sync") {
      const chain = boxes.get(u.searchParams.get("boxHash")!);
      return json({ boxAddress: "FakeBox", count: chain?.length ?? 0, lastSignature: chain ? `sig${chain.length}` : null });
    }
    if (u.pathname === "/api/restore") {
      const chain = boxes.get(u.searchParams.get("boxHash")!);
      return chain ? json({ boxAddress: "FakeBox", entries: chain }) : json({ error: "none" }, 404);
    }
    return json({ error: "not found" }, 404);
  };
  return { boxes, state, fetch };
}

function browser(chain: ReturnType<typeof fakeChain>, key = crypto.getRandomValues(new Uint8Array(16)), retryMs = 60_000) {
  const log = openCubeLog(`sync-${++n}`);
  const box = createBox({ key, log, solver });
  const syncer = createSyncer({ log, boxHash: box.keys.then((k) => k.boxHash), fetch: chain.fetch, retryMs });
  return { key, log, box, syncer };
}

describe("sync", () => {
  it("Play sends pending rows in order, marks them synced and fires onEntries", async () => {
    const chain = fakeChain();
    const { box, log, syncer } = browser(chain);
    await box.fileLetter(fixtureLetters[0], (await box.loadTree()).children[0].id);
    const local = await log.all();

    const synced: number[] = [];
    const off = log.onEntries((e) => synced.push(...e.filter((x) => x.synced).map((x) => x.seq)));
    const { signature } = await syncer.flushSync();
    off();

    expect(signature).toBe(`sig${local.length}`);
    expect([...chain.boxes.values()][0]).toEqual(local.map(({ position, moves }) => ({ position, moves })));
    expect(synced).toEqual(local.map((e) => e.seq));
    expect(await log.unsynced()).toEqual([]);
    expect(await syncer.syncStatus()).toEqual({ boxAddress: "FakeBox", lastSignature: signature, unsyncedCount: 0, queued: false });
    expect(await syncer.flushSync()).toEqual({ signature: null, signatures: [], queued: false }); // nothing left
  }, 60_000);

  it("returns every transaction of a sync, not just the last", async () => {
    const chain = fakeChain();
    const { box, syncer } = browser(chain);
    await box.ready;
    chain.state.splitReplies = true; // server replies with one signature per entry
    const { signature, signatures } = await syncer.flushSync();
    expect(signatures).toHaveLength(33);
    expect(signature).toBe(signatures.at(-1));
  }, 60_000);

  it("a lost reply doesn't duplicate entries on the next Play", async () => {
    const chain = fakeChain();
    const { box, log, syncer } = browser(chain);
    await box.ready;
    chain.state.dropReplies = 1;
    expect(await syncer.flushSync()).toMatchObject({ queued: true }); // waits instead of failing
    expect((await log.unsynced()).length).toBe(33); // chain has them, browser doesn't know yet
    await box.createFolder("Bank", 0);
    expect(await syncer.flushSync()).toMatchObject({ queued: false });
    expect([...chain.boxes.values()][0].length).toBe(await log.count());
    expect(await log.unsynced()).toEqual([]);
    syncer.stop();
  }, 60_000);
});

describe("offline queue", () => {
  it("offline, Play keeps the changes waiting and syncs them when the connection is back", async () => {
    const chain = fakeChain();
    const { box, log, syncer } = browser(chain, undefined, 50);
    await box.ready;
    chain.state.offline = true;

    const result = await syncer.flushSync();
    expect(result).toEqual({ signature: null, signatures: [], queued: true });
    expect((await syncer.syncStatus()).queued).toBe(true);
    expect((await log.unsynced()).length).toBe(33);
    await box.createFolder("Written offline", 0); // still works offline

    chain.state.offline = false;
    syncer.retryIfQueued(); // what the browser's "online" event calls
    await waitFor(async () => (await log.unsynced()).length === 0);
    expect([...chain.boxes.values()][0].length).toBe(await log.count());
    expect((await syncer.syncStatus()).queued).toBe(false);
  }, 60_000);

  it("Solana failing rejects with the server's message, and still retries on a timer", async () => {
    const chain = fakeChain();
    const { box, log, syncer } = browser(chain, undefined, 50);
    await box.ready;
    chain.state.serverDown = true;
    await expect(syncer.flushSync()).rejects.toThrow("Solana confirmation timed out");
    expect((await syncer.syncStatus()).queued).toBe(true);
    chain.state.serverDown = false;
    await waitFor(async () => (await log.unsynced()).length === 0); // nobody called retry: the timer did
    syncer.stop();
  }, 60_000);

  it("real errors (bad request) still throw instead of queueing", async () => {
    const chain = fakeChain();
    const { box, syncer } = browser(chain);
    await box.ready;
    chain.state.badRequest = true;
    await expect(syncer.flushSync()).rejects.toThrow(/bad/);
    expect((await syncer.syncStatus()).queued).toBe(false);
  }, 60_000);
});

// Generous: under a full parallel run the solver tests hog the CPU.
async function waitFor(check: () => Promise<boolean>, ms = 20_000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error("Timed out waiting");
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("restore", () => {
  it("rebuilds the identical tree on a fresh browser from the two scrambles alone", async () => {
    const chain = fakeChain();
    const a = browser(chain);
    const [money, housing] = (await a.box.loadTree()).children;
    const { nodeId } = await a.box.fileLetter(fixtureLetters[1], money.id);
    await a.box.applyChange(nodeId, { type: "move", parentId: housing.id });
    await a.box.applyChange(nodeId, { type: "todo", index: 0, done: true });
    await a.syncer.flushSync();
    const original = await a.box.loadTree();
    const pair = await keyToScrambles(a.key, solver);

    // Fresh browser: opened the app once (so it seeded its own random box), then restores.
    const b = browser(chain);
    await b.box.ready;
    const { key, tree } = await restoreBox({ scrambles: pair, log: b.log, scratch: openCubeLog(`scratch-${++n}`), solver, fetch: chain.fetch });
    expect(key).toEqual(a.key);
    expect(tree).toEqual(original);
    expect(await b.log.unsynced()).toEqual([]);
  }, 120_000);

  it("a fresh browser that seeded demo letters can still be restored over", async () => {
    const chain = fakeChain();
    const a = browser(chain);
    await a.box.ready;
    await a.syncer.flushSync();
    const demo = fixtureLetters.slice(0, 2);
    const log = openCubeLog(`sync-${++n}`);
    await createBox({ key: crypto.getRandomValues(new Uint8Array(16)), log, solver, demoLetters: demo }).ready;
    const opts = { log, scratch: openCubeLog(`scratch-${++n}`), solver, fetch: chain.fetch };
    const pair = await keyToScrambles(a.key, solver);
    await expect(restoreBox({ scrambles: pair, ...opts })).rejects.toThrow(/Press Play/); // without knowing the seed size
    const { tree } = await restoreBox({ scrambles: pair, ...opts, seedCubes: seedCubeCount(demo) });
    expect(tree).toEqual(await a.box.loadTree());
  }, 120_000);

  it("a carer opens someone's backup in memory without touching their own box", async () => {
    const chain = fakeChain();
    const a = browser(chain);
    const [money] = (await a.box.loadTree()).children;
    await a.box.fileLetter(fixtureLetters[2], money.id);
    await a.syncer.flushSync();
    const pair = await keyToScrambles(a.key, solver);

    const carer = browser(chain);
    await carer.box.createFolder("Carer's own", 0);
    const before = await carer.log.all();
    expect(await openBackup({ scrambles: pair, solver, fetch: chain.fetch })).toEqual(await a.box.loadTree());
    expect(await carer.log.all()).toEqual(before);

    const nobody = await keyToScrambles(crypto.getRandomValues(new Uint8Array(16)), solver);
    await expect(openBackup({ scrambles: nobody, solver, fetch: chain.fetch })).rejects.toBeInstanceOf(BadScramblesError);
    await expect(openBackup({ scrambles: ["R U X", "F"], solver, fetch: chain.fetch })).rejects.toBeInstanceOf(BadScramblesError);
  }, 120_000);

  it("refuses to overwrite unsynced work, and says when there's no box", async () => {
    const chain = fakeChain();
    const a = browser(chain);
    await a.box.ready;
    await a.syncer.flushSync();
    const pair = await keyToScrambles(a.key, solver);

    const b = browser(chain);
    await b.box.createFolder("Unsynced", 0);
    const opts = { log: b.log, scratch: openCubeLog(`scratch-${++n}`), solver, fetch: chain.fetch };
    await expect(restoreBox({ scrambles: pair, ...opts })).rejects.toThrow(/Press Play/);

    const nobody = await keyToScrambles(crypto.getRandomValues(new Uint8Array(16)), solver);
    await expect(restoreBox({ scrambles: nobody, ...opts })).rejects.toThrow(/No box/);
  }, 60_000);
});
