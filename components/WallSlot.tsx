"use client";

// Stand-in for the cube wall: a plain, accessible grid of letter tiles.
// TODO: swap for Person 4's CubeWall from components/wall when it lands; same props.

import { useEffect, useRef } from "react";
import type { LoadedLetter } from "@/lib/letters";
import { drawerLabels } from "@/lib/modes";

export interface WallProps {
  letters: LoadedLetter[];
  onOpen: (id: string) => void;
  highlightId: string | null;
  reduceMotion: boolean;
}

export default function WallSlot({ letters, onOpen, highlightId, reduceMotion }: WallProps) {
  const highlightRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!highlightId || !highlightRef.current) return;
    highlightRef.current.focus();
    highlightRef.current.scrollIntoView({
      block: "center",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [highlightId, reduceMotion]);

  return (
    <ul className="wall" aria-label="Cube wall">
      {letters.map(({ record }) => {
        const highlighted = record.id === highlightId;
        return (
          <li key={record.id}>
            <button
              type="button"
              ref={highlighted ? highlightRef : undefined}
              className={highlighted ? "wall-tile wall-tile-found" : "wall-tile"}
              onClick={() => onOpen(record.id)}
            >
              {highlighted && <span className="found">Found it</span>}
              <span className="wall-sender">{record.sender}</span>
              <span className="wall-drawer">{drawerLabels[record.drawer]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
