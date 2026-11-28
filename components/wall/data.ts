// Where the warehouse gets its data from.
// Now: Chris's fake database (in memory, resets on reload).
// Later: change both "../../lib/cube/fake" paths below to "../../lib/cube" to use the real one.
export {
  applyChange,
  createFolder,
  cubeMoves,
  decodeCube,
  fileLetter,
  flushSync,
  getLog,
  loadTree,
  onEntries,
  syncStatus,
} from "../../lib/cube/fake";
export type { Change, Entry, Role, TreeNode } from "../../lib/cube/types";
