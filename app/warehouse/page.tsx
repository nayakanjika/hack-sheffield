"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { applyChange, flushSync, getLog, loadTree, type Change, type Entry, type TreeNode } from "../../components/wall/data";
import type { View } from "../../components/wall/types";

const CubeWall = dynamic(() => import("../../components/wall/CubeWall"), { ssr: false });

const VIEWS: { id: View; label: string }[] = [
  { id: "user", label: "User" },
  { id: "backend", label: "Backend" },
  { id: "outsider", label: "Outsider" },
];

const MESSAGE: CSSProperties = { padding: 40, font: "16px sans-serif", color: "#444441" };
const PANEL: CSSProperties = {
  position: "absolute", left: 16, bottom: 16, background: "#FFFFFF", border: "1px solid #D3D1C7",
  borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 6,
  font: "13px sans-serif", color: "#2C2C2A",
};
const BUTTON: CSSProperties = {
  padding: "6px 10px", borderRadius: 8, border: "1px solid #D3D1C7", background: "#FFFFFF",
  font: "13px sans-serif", color: "#2C2C2A", cursor: "pointer", textAlign: "left",
};
const PLAY_BAR: CSSProperties = {
  position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)", maxWidth: "60vw",
  background: "#FBF1DC", color: "#633806", border: "1px solid #EBD9B4", borderRadius: 10,
  padding: "10px 14px", display: "flex", gap: 12, alignItems: "center", font: "14px sans-serif",
};
const PLAY_BUTTON: CSSProperties = {
  background: "#633806", color: "#FFFFFF", border: "none", borderRadius: 8,
  padding: "6px 14px", font: "500 14px sans-serif", cursor: "pointer",
};
const TOGGLE: CSSProperties = {
  position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 2,
  background: "#FFFFFF", border: "1px solid #D3D1C7", borderRadius: 999, padding: 3,
};
const tab = (active: boolean): CSSProperties => ({
  border: "none", borderRadius: 999, padding: "6px 14px", font: "500 13px sans-serif", cursor: "pointer",
  background: active ? "#1F1E1C" : "transparent", color: active ? "#FFFFFF" : "#444441",
});

function groupMoves(entries: Entry[]): Record<number, string> {
  const moves: Record<number, string> = {};
  for (const e of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (!e.moves) continue;
    moves[e.position] = moves[e.position] ? `${moves[e.position]} ${e.moves}` : e.moves;
  }
  return moves;
}

function unsyncedPositions(entries: Entry[]): Record<number, boolean> {
  const out: Record<number, boolean> = {};
  for (const e of entries) if (!e.synced) out[e.position] = true;
  return out;
}

function filesIn(node: TreeNode): TreeNode[] {
  return node.kind === "file" ? [node] : node.children.flatMap(filesIn);
}

type Pick = (root: TreeNode) => { nodeId: number; change: Change } | null;

export default function WarehousePage() {
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [moves, setMoves] = useState<Record<number, string>>({});
  const [unsynced, setUnsynced] = useState<Record<number, boolean>>({});
  const [extra, setExtra] = useState<Record<number, string>>({});
  const [pending, setPending] = useState<string[]>([]);
  const [playToken, setPlayToken] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<View>("user");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [loadedTree, log] = await Promise.all([loadTree(), getLog()]);
    setTree(loadedTree);
    setMoves(groupMoves(log));
    setUnsynced(unsyncedPositions(log));
  }, []);

  useEffect(() => {
    reload().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [reload]);

  async function makeChange(label: string, pick: Pick) {
    if (playing) return;
    const picked = pick(await loadTree());
    if (!picked) return;
    const { entries } = await applyChange(picked.nodeId, picked.change);
    setExtra((prev) => {
      const next = { ...prev };
      for (const e of entries) {
        if (e.moves) next[e.position] = next[e.position] ? `${next[e.position]} ${e.moves}` : e.moves;
      }
      return next;
    });
    setPending((prev) => [...prev, label]);
    setUnsynced(unsyncedPositions(await getLog()));
  }

  async function syncNow() {
    await flushSync();
    setUnsynced(unsyncedPositions(await getLog()));
  }

  const tickTodo = () =>
    makeChange("to-do ticked", (root) => {
      for (const f of filesIn(root)) {
        const index = f.status?.todosDone.findIndex((done) => !done) ?? -1;
        if (index >= 0) return { nodeId: f.id, change: { type: "todo", index, done: true } };
      }
      return null;
    });

  const moveLetter = () =>
    makeChange("letter moved", (root) => {
      const folders = root.children.filter((c) => c.kind === "folder");
      const from = folders.find((f) => f.children.some((c) => c.kind === "file"));
      if (!from) return null;
      const to = folders[(folders.indexOf(from) + 1) % folders.length];
      const letter = from.children.find((c) => c.kind === "file");
      return letter && to !== from ? { nodeId: letter.id, change: { type: "move", parentId: to.id } } : null;
    });

  const deleteLetter = () =>
    makeChange("letter deleted", (root) => {
      const all = filesIn(root);
      const last = all[all.length - 1];
      return last ? { nodeId: last.id, change: { type: "delete" } } : null;
    });

  const play = () => {
    setPlaying(true);
    setPlayToken((n) => n + 1);
  };

  const onChangeDone = useCallback(() => {
    reload().then(() => {
      setExtra({});
      setPending([]);
      setPlaying(false);
    });
  }, [reload]);

  if (error) return <main style={MESSAGE}>Couldn&apos;t load the cubes: {error}</main>;
  if (!tree) return <main style={MESSAGE}>Loading cubes…</main>;

  const waiting = Object.keys(unsynced).length;

  return (
    <main style={{ position: "relative", width: "100vw", height: "100vh" }}>
      <CubeWall
        tree={tree}
        moves={moves}
        extra={extra}
        unsynced={unsynced}
        view={view}
        changeToken={playToken}
        onChangeDone={onChangeDone}
      />

      <div role="group" aria-label="Warehouse view" style={TOGGLE}>
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            style={tab(view === v.id)}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div style={PANEL}>
        <div style={{ fontWeight: 600, marginBottom: 2 }}>Try a change (demo)</div>
        <button type="button" style={BUTTON} onClick={tickTodo}>Tick a to-do</button>
        <button type="button" style={BUTTON} onClick={moveLetter}>Move a letter</button>
        <button type="button" style={BUTTON} onClick={deleteLetter}>Delete a letter</button>
        <button type="button" style={BUTTON} onClick={syncNow} disabled={!waiting}>
          {waiting ? `Sync to Solana (${waiting} waiting)` : "All synced to Solana"}
        </button>
      </div>

      {pending.length > 0 && (
        <div role="status" style={PLAY_BAR}>
          <span>
            {playing
              ? "Playing changes…"
              : `${pending.length} change${pending.length > 1 ? "s" : ""} ready: ${pending.join(", ")}`}
          </span>
          {!playing && (
            <button type="button" style={PLAY_BUTTON} onClick={play}>
              Play
            </button>
          )}
        </div>
      )}
    </main>
  );
}