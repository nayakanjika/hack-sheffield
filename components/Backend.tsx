"use client";

// Backend and Outsider views: what the cube database and Solana see. No letter content here.

import { useEffect, useState } from "react";
import {
  cubeMoves,
  faceletsFor,
  flushSync,
  getLog,
  onEntries,
  syncStatus,
  type Entry,
  type SyncStatus,
} from "@/lib/letters";
import { explorerTxUrl } from "@/lib/solana/types";

const NOT_YET = "Not available yet";
const LOG_CAP = 100;

/** Live CubeLog, newest first, capped. null = not available yet. */
function useCubeLog(cap = LOG_CAP): Entry[] | null {
  const [entries, setEntries] = useState<Entry[] | null>([]);
  useEffect(() => {
    const bySeq = new Map<number, Entry>();
    const show = () => setEntries([...bySeq.values()].sort((a, b) => b.seq - a.seq).slice(0, cap));
    const add = (list: Entry[]) => {
      for (const e of list) bySeq.set(e.seq, e);
      show();
    };
    getLog().then(add, () => setEntries(null));
    try {
      return onEntries(add);
    } catch {
      return undefined;
    }
  }, [cap]);
  return entries;
}

export function CubeLogPanel({ onSelect }: { onSelect?: (position: number) => void }) {
  const entries = useCubeLog();
  return (
    <section aria-labelledby="cubelog-heading" className="backend-panel">
      <h2 id="cubelog-heading">CubeLog</h2>
      {entries === null ? (
        <p>{NOT_YET}</p>
      ) : (
        <ol className="cubelog">
          {entries.map((e) => {
            const text = `#${e.seq} · cube ${e.position} · ${e.moves || "(no change)"} · ${e.synced ? "synced" : "not synced"}`;
            return (
              <li key={e.seq}>
                {onSelect ? (
                  <button type="button" className="cubelog-entry" onClick={() => onSelect(e.position)}>
                    {text}
                  </button>
                ) : (
                  <span className="cubelog-entry">{text}</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function SolanaPanel() {
  const [status, setStatus] = useState<SyncStatus | null | undefined>(undefined);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = () => void syncStatus().then(setStatus, () => setStatus(null));
  useEffect(() => {
    refresh();
    return onEntries(refresh);
  }, []);

  async function syncNow() {
    setSyncing(true);
    setMessage("");
    try {
      const { signature } = await flushSync();
      setMessage(signature ? "Synced to Solana." : "Nothing to sync.");
    } catch {
      setMessage(navigator.onLine ? "Sync failed. Try again." : "You're offline. Sync when you're back online.");
    } finally {
      setSyncing(false);
      refresh();
    }
  }
  return (
    <section aria-labelledby="solana-heading" className="backend-panel">
      <h2 id="solana-heading">Solana</h2>
      {status === null ? (
        <p>{NOT_YET}</p>
      ) : status ? (
        <dl>
          <dt>Box address</dt>
          <dd className="mono">{status.boxAddress ?? "None yet"}</dd>
          <dt>Last signature</dt>
          <dd className="mono">
            {status.lastSignature ? (
              <a href={explorerTxUrl(status.lastSignature)}>
                {status.lastSignature}
              </a>
            ) : (
              "None yet"
            )}
          </dd>
          <dt>Not yet synced</dt>
          <dd>{status.unsyncedCount === 1 ? "1 entry" : `${status.unsyncedCount} entries`}</dd>
        </dl>
      ) : null}
      {status && (
        <button type="button" onClick={() => void syncNow()} disabled={syncing || status.unsyncedCount === 0}>
          {syncing ? "Syncing…" : "Sync now"}
        </button>
      )}
      <p role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}

function CubeInspector({ position }: { position: number | null }) {
  const [moves, setMoves] = useState<string[] | null | undefined>(undefined);
  useEffect(() => {
    if (position === null) return;
    cubeMoves(position).then(setMoves, () => setMoves(null));
  }, [position]);
  return (
    <section aria-labelledby="inspector-heading" className="backend-panel">
      <h2 id="inspector-heading">Cube inspector</h2>
      {position === null ? (
        <p>Choose an entry in the CubeLog to inspect its cube.</p>
      ) : moves === null ? (
        <p>{NOT_YET}</p>
      ) : (
        <>
          <p>Cube {position}</p>
          {/* 3D VIEW SLOT: the user's 3D cube view mounts here (id="cube-3d-view", data-position). */}
          <div id="cube-3d-view" className="cube-3d-view" data-position={position} />
          {moves && (
            <>
              <h3>Facelets</h3>
              <p className="mono">{faceletsFor(moves)}</p>
              <h3>Moves</h3>
              <ol className="mono">
                {moves.map((m, i) => (
                  <li key={i}>{m || "(no change)"}</li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** Backend view: replaces the letter panel with CubeLog, Solana and the cube inspector. */
export function BackendPanels() {
  const [position, setPosition] = useState<number | null>(null);
  return (
    <>
      <CubeLogPanel onSelect={setPosition} />
      <SolanaPanel />
      <CubeInspector position={position} />
    </>
  );
}

/** Outsider view of the wall: cubes only, no names, senders or summaries. */
export function OutsiderWall() {
  const entries = useCubeLog(Infinity);
  if (entries === null) return <p>{NOT_YET}</p>;
  const counts = new Map<number, number>();
  for (const e of entries) counts.set(e.position, (counts.get(e.position) ?? 0) + 1);
  return (
    <ul className="wall" aria-label="Cubes (no key)">
      {[...counts].sort((a, b) => a[0] - b[0]).map(([position, count]) => (
        <li key={position} className="wall-tile outsider-tile">
          <span className="wall-sender">Cube {position}</span>
          <span className="wall-drawer">{count === 1 ? "1 change" : `${count} changes`}</span>
        </li>
      ))}
    </ul>
  );
}
