// Carer-only, read-only restore. Uses Chris's restoreBox() but into a throwaway log, so it
// never replaces the carer's own box (lib/cube restore() would) and nothing stays on the device:
// the temporary databases are wiped and deleted as soon as the letters are decoded.
import Dexie from "dexie";
import { openCubeLog } from "@/lib/db";
import { restoreBox } from "@/lib/cube/restore";
import { getSolver } from "@/lib/cube/solver";
import type { TreeNode } from "@/lib/cube/types";

export class NoBackupError extends Error {}

type Deps = Pick<Parameters<typeof restoreBox>[0], "fetch" | "baseUrl" | "solver">;

/** `deps` is only for tests (fake Solana); the app uses the real /api/restore and solver. */
export async function viewBoxReadOnly(pair: [string, string], deps: Partial<Deps> = {}): Promise<TreeNode> {
  const id = crypto.randomUUID();
  const names = [`cubicle-carer-${id}`, `cubicle-carer-check-${id}`];
  const [log, scratch] = names.map((n) => openCubeLog(n));
  try {
    const { tree } = await restoreBox({
      scrambles: pair,
      log,
      scratch,
      seedCubes: 0,
      ...deps,
      solver: deps.solver ?? getSolver(),
    });
    return tree; // plain decoded objects; held only in React state
  } catch (err) {
    if (err instanceof Error && /No box on Solana/i.test(err.message)) throw new NoBackupError(err.message);
    throw err;
  } finally {
    await Promise.allSettled([log.clear(), scratch.clear()]);
    await Promise.allSettled(names.map((n) => Dexie.delete(n)));
  }
}
