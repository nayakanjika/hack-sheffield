"use client";

// The on-screen help while flying: which keys do what, and a button to land.

import type { CSSProperties } from "react";
import { theme } from "../wall/theme";

const KEY: CSSProperties = {
  display: "inline-block", minWidth: 20, padding: "1px 5px", margin: "0 1px", borderRadius: 4,
  border: `1px solid ${theme.cardBorder}`, background: theme.page, fontSize: 12, fontWeight: 600, textAlign: "center",
};

export default function FlightHud({ onStop }: { onStop: () => void }) {
  return (
    <div
      role="region"
      aria-label="Flying"
      style={{
        position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)",
        display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", justifyContent: "center",
        maxWidth: "calc(100% - 32px)", background: theme.card, border: `1px solid ${theme.cardBorder}`,
        borderRadius: 8, padding: "8px 14px", fontFamily: theme.font, fontSize: 13, color: theme.text,
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.12)",
      }}
    >
      <span style={{ fontWeight: 600 }}>Flying</span>
      <span>
        <kbd style={KEY}>W</kbd><kbd style={KEY}>A</kbd><kbd style={KEY}>S</kbd><kbd style={KEY}>D</kbd> to move
      </span>
      <span>
        <kbd style={KEY} aria-label="Arrow keys">← ↑ ↓ →</kbd> to look
      </span>
      <span>
        <kbd style={KEY}>Esc</kbd> to stop
      </span>
      <button
        type="button"
        className="cw-focus"
        onClick={onStop}
        style={{
          borderRadius: 4, padding: "5px 12px", fontFamily: theme.font, fontSize: 13, fontWeight: 600,
          cursor: "pointer", background: theme.accent, color: theme.bar.bg, border: "none",
        }}
      >
        Stop flying
      </button>
    </div>
  );
}
