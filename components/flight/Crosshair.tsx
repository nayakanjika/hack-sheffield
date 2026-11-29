"use client";

// A plus in the middle of the warehouse view while flying. It turns gold when a cube is in range.

import type { CSSProperties } from "react";
import { theme } from "../wall/theme";

const ARM = 9;
const GAP = 4;

export default function Crosshair({ active }: { active: boolean }) {
  const colour = active ? theme.accent : theme.card;
  const arm = (style: CSSProperties) => (
    <span style={{ position: "absolute", background: colour, boxShadow: "0 0 0 1px rgba(0, 0, 0, 0.45)", ...style }} />
  );
  return (
    <div
      aria-hidden="true"
      style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, pointerEvents: "none" }}
    >
      {arm({ left: -1, top: -GAP - ARM, width: 2, height: ARM })}
      {arm({ left: -1, top: GAP, width: 2, height: ARM })}
      {arm({ top: -1, left: -GAP - ARM, width: ARM, height: 2 })}
      {arm({ top: -1, left: GAP, width: ARM, height: 2 })}
      {active && arm({ left: -1.5, top: -1.5, width: 3, height: 3, borderRadius: 2 })}
    </div>
  );
}
