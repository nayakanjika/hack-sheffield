// Sync and restore against an in-memory chain that follows the box_log rules.
// The real devnet run is lib/solana/devnet.test.ts (SOLANA_IT=1).
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openCubeLog } from "../db";
import { fixtureLetters } from "../fixtures";
import type { BoxEntry } from "../solana/types";
import { createBox } from "./box";
import { restoreBox } from "./restore";
import { keyToScrambles } from "./scrambles";
import { createLocalSolver } from "./solver";
import { createSyncer } from "./sync";

const solver = createLocalSolver();
let n = 0;

/** Fake /api/sync + /api/restore. `dropReplies` loses the next N POST replies after writing. */
function fakeChain() {
  const boxes = new Map<string, BoxEntry[]>();
  const state = { dropReplies: 0, posts: 0 };
  const fetch = async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://local");
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (u.pathname === "/api/sync" && init?.method === "POST") {
      state.posts++;
      const { boxHash, from, entries } = JSON.parse(String(init.body));
      const chain = boxes.get(boxHash) ?? boxes.set(boxHash, []).get(boxHash)!;
      if (from > chain.length) return json({ error: "conflict" }, 409);
      chain.push(...entries.slice(chain.length - from));
      if (state.dropReplies > 0) {
        state.dropReplies--;
        throw new TypeError("Failed to fetch");
      }
      return json({ boxAddress: "FakeBox", count: chain.length, signatures: [`sig${chain.length}`] });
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

function browser(chain: ReturnType<typeof fakeChain>, key = crypto.getRandomValues(new Uint8Array(16))) {
  const log = openCubeLog(`sync-${++n}`);
  const box = createBox({ key, log, solver });
  const syncer = createSyncer({ log, boxHash: box.keys.then((k) => k.boxHash), fetch: chain.fetch });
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
    expect(await syncer.syncStatus()).toEqual({ boxAddress: "FakeBox", lastSignature: signature, unsyncedCount: 0 });
    expect(await syncer.flushSync()).toEqual({ signature: null }); // nothing left
  }, 60_000);

  it("a lost reply doesn't duplicate entries on the next Play", async () => {
    const chain = fakeChain();
    const { box, log, syncer } = browser(chain);
    await box.ready;
    chain.state.dropReplies = 1;
    await expect(syncer.flushSync()).rejects.toThrow();
    expect((await log.unsynced()).length).toBe(33); // chain has them, browser doesn't know yet
    await box.createFolder("Bank", 0);
    await syncer.flushSync();
    expect([...chain.boxes.values()][0].length).toBe(await log.count());
    expect(await log.unsynced()).toEqual([]);
  }, 60_000);
});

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
