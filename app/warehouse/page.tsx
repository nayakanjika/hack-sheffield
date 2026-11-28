"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type CSSProperties } from "react";
import { getLog, loadTree, type Entry, type TreeNode } from "../../components/wall/data";

const CubeWall = dynamic(() => import("../../components/wall/CubeWall"), { ssr: false });

const MESSAGE: CSSProperties = { padding: 40, font: "16px sans-serif", color: "#444441" };

function groupMoves(entries: Entry[]): Record<number, string> {
  const moves: Record<number, string> = {};
  for (const e of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (!e.moves) continue;
    moves[e.position] = moves[e.position] ? `${moves[e.position]} ${e.moves}` : e.moves;
  }
  return moves;
}

export default function WarehousePage() {
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [moves, setMoves] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadTree(), getLog()])
      .then(([loadedTree, log]) => {
        if (cancelled) return;
        setTree(loadedTree);
        setMoves(groupMoves(log));
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <main style={MESSAGE}>Couldn&apos;t load the cubes: {error}</main>;
  if (!tree) return <main style={MESSAGE}>Loading cubes…</main>;

  return (
    <main style={{ width: "100vw", height: "100vh" }}>
      <CubeWall tree={tree} moves={moves} />
    </main>
  );
}