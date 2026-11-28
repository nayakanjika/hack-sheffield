// The carer view must decode someone's letters WITHOUT touching the carer's own box,
// and must leave no trace on the device.
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { openCubeLog } from "@/lib/db";
import { fixtureLetters } from "@/lib/fixtures";
import { createBox } from "@/lib/cube/box";
import { bytesToHex } from "@/lib/cube/codec";
import { keyToScrambles } from "@/lib/cube/scrambles";
import { createLocalSolver } from "@/lib/cube/solver";
import type { TreeNode } from "@/lib/cube/types";
import { NoBackupError, viewBoxReadOnly } from "./viewBox";

const solver = createLocalSolver();
const files = (n: TreeNode): TreeNode[] => (n.kind === "file" ? [n] : n.children.flatMap(files));

/** Fake GET /api/restore serving whatever boxes we publish. */
function fakeRestore() {
  const boxes = new Map<string, { position: number; moves: string }[]>();
  const fetch = async (url: string) => {
    const u = new URL(url, "http://local");
    const entries = boxes.get(u.searchParams.get("boxHash") ?? "");
    return entries
      ? new Response(JSON.stringify({ boxAddress: "FakeBox", entries }))
      : new Response(JSON.stringify({ error: "none" }), { status: 404 });
  };
  return { boxes, fetch };
}

describe("carer viewBoxReadOnly", () => {
  it("shows the person's letters, leaves the carer's own box alone, and deletes its temp databases", async () => {
    const chain = fakeRestore();

    // The person: files two letters, "syncs" them to the fake chain.
    const personKey = crypto.getRandomValues(new Uint8Array(16));
    const personLog = openCubeLog("person");
    const person = createBox({ key: personKey, log: personLog, solver });
    const folder = (await person.loadTree()).children[0].id;
    await person.fileLetter(fixtureLetters[0], folder);
    await person.fileLetter(fixtureLetters[2], folder);
    chain.boxes.set(bytesToHex((await person.keys).boxHash), (await personLog.all()).map(({ position, moves }) => ({ position, moves })));
    const scrambles = await keyToScrambles(personKey, solver);

    // The carer: has their own box on this device already.
    const carerLog = openCubeLog("cubicle");
    const carer = createBox({ key: crypto.getRandomValues(new Uint8Array(16)), log: carerLog, solver });
    await carer.fileLetter(fixtureLetters[4], (await carer.loadTree()).children[0].id);
    const carerBefore = await carerLog.all();
    const dbsBefore = await Dexie.getDatabaseNames();

    const tree = await viewBoxReadOnly(scrambles, { fetch: chain.fetch, solver });

    const senders = files(tree).map((f) => f.record?.sender).sort();
    expect(senders).toEqual(expect.arrayContaining([fixtureLetters[0].sender, fixtureLetters[2].sender]));
    expect(senders).not.toContain(fixtureLetters[4].sender);
    expect(await carerLog.all()).toEqual(carerBefore); // carer's own box untouched
    expect(await Dexie.getDatabaseNames()).toEqual(dbsBefore); // no temp databases left
  }, 120_000);

  it("reports a missing backup clearly and still cleans up", async () => {
    const chain = fakeRestore();
    const scrambles = await keyToScrambles(crypto.getRandomValues(new Uint8Array(16)), solver);
    const dbsBefore = await Dexie.getDatabaseNames();
    await expect(viewBoxReadOnly(scrambles, { fetch: chain.fetch, solver })).rejects.toBeInstanceOf(NoBackupError);
    expect(await Dexie.getDatabaseNames()).toEqual(dbsBefore);
  }, 120_000);
});
