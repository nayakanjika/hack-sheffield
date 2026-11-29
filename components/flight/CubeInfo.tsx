"use client";

// The panel for the cube under the flight crosshair: its position, its role, and every change in its log
// (one line per entry, replayed from solved, in order).

import { Fragment, useEffect, useState } from "react";
import { cubeMoves } from "../wall/data";
import type { CubeSlot } from "../wall/layout";
import { theme } from "../wall/theme";
import { historySummary, moveHistory, type MoveHistory } from "./moveHistory";

export default function CubeInfo({ slot, showRole, version }: {
  slot: CubeSlot;
  /** Off in the Outsider view: Solana only sees positions and moves. */
  showRole: boolean;
  /** Changes whenever this cube gets new moves, so the panel reloads its history. */
  version: string;
}) {
  const [loaded, setLoaded] = useState<{ position: number; history: MoveHistory } | null>(null);

  useEffect(() => {
    let current = true;
    cubeMoves(slot.position).then(
      (entries) => current && setLoaded({ position: slot.position, history: moveHistory(entries) }),
      () => current && setLoaded(null),
    );
    return () => {
      current = false;
    };
  }, [slot.position, version]);

  const history = loaded?.position === slot.position ? loaded.history : null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "absolute", top: 16, left: 16, maxWidth: 400, pointerEvents: "none",
        background: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: 8, padding: "10px 14px",
        fontFamily: theme.font, fontSize: 14, color: theme.text, boxShadow: "0 2px 8px rgba(0, 0, 0, 0.12)",
      }}
    >
      <div style={{ fontWeight: 600 }}>Cube {slot.position}</div>
      <div style={{ color: theme.textMuted, marginTop: 2 }}>
        {showRole ? `${String(slot.role)} cube · ` : ""}
        {history ? historySummary(history) : "Reading moves…"}
      </div>
      {history && (
        <ol
          style={{
            listStyle: "none", margin: "8px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 4,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12,
          }}
        >
          {history.lines.map((line, i) => (
            <Fragment key={line.n}>
              <li style={{ display: "flex", gap: 8 }}>
                <span style={{ color: theme.textMuted, flex: "none", minWidth: 22, textAlign: "right" }}>{line.n}.</span>
                <span style={{ overflowWrap: "anywhere" }}>
                  {line.moves || <span style={{ color: theme.textMuted }}>no moves (stays solved)</span>}
                </span>
              </li>
              {i === 0 && history.hidden > 0 && (
                <li style={{ color: theme.textMuted, paddingLeft: 30 }}>… {history.hidden} more changes</li>
              )}
            </Fragment>
          ))}
        </ol>
      )}
    </div>
  );
}
