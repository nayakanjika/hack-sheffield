// Temporary, to be replaced by the Dexie audio table in Person 3's lib/db.ts; keep the signatures.

const CACHE_NAME = "cubicle-audio";

function keyFor(letterId: string): string {
  return `/audio/${encodeURIComponent(letterId)}`;
}

export async function getCachedAudio(letterId: string): Promise<Blob | null> {
  try {
    if (typeof caches === "undefined") return null;
    const cache = await caches.open(CACHE_NAME);
    const res = await cache.match(keyFor(letterId));
    return res ? await res.blob() : null;
  } catch {
    return null;
  }
}

export async function saveCachedAudio(letterId: string, blob: Blob): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(CACHE_NAME);
    await cache.put(
      keyFor(letterId),
      new Response(blob, { headers: { "Content-Type": blob.type || "audio/mpeg" } }),
    );
  } catch {
    // Storage full or unavailable: we just won't have it offline.
  }
}
