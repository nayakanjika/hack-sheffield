// What the flight crosshair shows about the cube it's aimed at. Pure, so vitest checks it without WebGL.

/** How far the crosshair reaches: about 5 cube-widths (cubes sit 3 units apart). Fly closer to read further cubes. */
export const AIM_RANGE = 15;

/** One log entry of a cube: its number in the cube's history (1 = when it was written) and its moves. */
export interface MoveLine { n: number; moves: string; count: number }

export interface MoveHistory {
  lines: MoveLine[];
  /** Entries left out between the first and the last few, when the history is long. */
  hidden: number;
  /** Moves across every entry. */
  total: number;
  changes: number;
}

const countMoves = (moves: string) => moves.split(/\s+/).filter(Boolean).length;

/**
 * A cube's log entries (cubeMoves(position), oldest first) as numbered lines. Long histories keep the first entry
 * (how the cube was written) and the latest `max - 1` changes.
 */
export function moveHistory(entries: string[], max = 8): MoveHistory {
  const all = entries.map((moves, i) => ({ n: i + 1, moves: moves.trim(), count: countMoves(moves) }));
  const lines = all.length > max ? [all[0], ...all.slice(all.length - (max - 1))] : all;
  return {
    lines,
    hidden: all.length - lines.length,
    total: all.reduce((sum, l) => sum + l.count, 0),
    changes: all.length,
  };
}

/** "34 moves over 3 changes", "1 move in 1 change". */
export function historySummary(h: MoveHistory): string {
  const moves = `${h.total} move${h.total === 1 ? "" : "s"}`;
  return h.changes === 1 ? `${moves} in 1 change` : `${moves} over ${h.changes} changes`;
}
