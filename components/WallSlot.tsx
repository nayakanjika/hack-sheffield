"use client";

// Stand-in for the cube wall: a plain, accessible grid of letter tiles.
// TODO: swap for Person 4's CubeWall from components/wall when it lands; same props.

import { useEffect, useRef } from "react";
import type { LoadedLetter } from "@/lib/letters";
import { drawerLabel } from "@/lib/modes";

export interface WallProps {
  letters: LoadedLetter[];
  onOpen: (id: string) => void;
  highlightId: string | null;
  reduceMotion: boolean;
}

// reduceMotion is part of the CubeWall contract; the plain grid has no motion to reduce.
export default function WallSlot({ letters, onOpen, highlightId }: WallProps) {
  const highlightRef = useRef<HTMLButtonElement>(null);

  // Only take focus when the highlight comes from the URL (?highlight=, e.g. voice search),
  // not when a letter was picked in the folder tree, so focus stays where the user is.
  useEffect(() => {
    if (highlightId && highlightId === new URLSearchParams(location.search).get("highlight")) {
      highlightRef.current?.focus();
    }
  }, [highlightId]);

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
              <span className="wall-drawer">{drawerLabel(record.drawer)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
