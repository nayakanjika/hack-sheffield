// Temporary until Person 3's lib/db.ts photoQueue table; keep the signatures.
// Photos taken offline wait in Cache Storage until the connection comes back.

import { scanLetter } from "@/lib/api";
import { flushSync } from "@/lib/letters";
import { readReady, saveReady } from "@/lib/pending";
import type { Settings } from "@/lib/settings";

const CACHE_NAME = "cubicle-photo-queue";

export async function addToQueue(
  blob: Blob,
  language: string,
  readingLevel: Settings["readingLevel"],
): Promise<void> {
  const cache = await caches.open(CACHE_NAME);
  await cache.put(
    `/queue/${crypto.randomUUID()}`,
    new Response(blob, {
      headers: {
        "Content-Type": blob.type,
        "X-Language": language,
        "X-Reading-Level": readingLevel,
        "X-Created-At": new Date().toISOString(),
      },
    }),
  );
}

/** Scans every queued photo, moves the results to cubicle.ready, then syncs. */
export async function processQueue(): Promise<void> {
  const cache = await caches.open(CACHE_NAME);
  for (const request of await cache.keys()) {
    const res = await cache.match(request);
    if (!res) continue;
    const result = await scanLetter(
      await res.blob(),
      res.headers.get("X-Language") ?? "en",
      res.headers.get("X-Reading-Level") === "standard" ? "standard" : "simple",
    );
    saveReady([...readReady(), result]);
    await cache.delete(request);
  }
  await flushSync();
}
