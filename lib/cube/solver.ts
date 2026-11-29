// Solvers. The browser uses one Web Worker (initSolver takes seconds, runs once there).
// Node (tests, scripts) solves in-process.
import Cube from "cubejs";
import type { Solver } from "./moves";
import type { CubeState } from "./types";

export interface SolverStats {
  calls: number;
  totalMs: number;
  maxMs: number;
  initMs: number | null;
}

export type TimedSolver = Solver & { stats: SolverStats };

function newStats(): SolverStats {
  return { calls: 0, totalMs: 0, maxMs: 0, initMs: null };
}

function record(stats: SolverStats, ms: number) {
  stats.calls++;
  stats.totalMs += ms;
  stats.maxMs = Math.max(stats.maxMs, ms);
}

/** In-process solver for Node. Blocks the thread: never use it in the browser UI. */
export function createLocalSolver(): TimedSolver {
  const stats = newStats();
  let ready = false;
  return {
    stats,
    async solve(state: CubeState) {
      if (!ready) {
        const t = performance.now();
        Cube.initSolver();
        stats.initMs = performance.now() - t;
        ready = true;
      }
      const t = performance.now();
      const moves = new Cube(state).solve();
      record(stats, performance.now() - t);
      return moves;
    },
  };
}

type Reply = { id: number; moves?: string; ms: number; error?: string };

/**
 * Browser solver backed by lib/cube/solver.worker.ts. Calls are answered in order.
 * If the worker can't start (seen in production builds: "Missing worker bootstrap config"), it falls back to
 * solving on the page: slower (the first solve blocks for a few seconds), but the app still loads.
 */
export function createWorkerSolver(): TimedSolver & { init(): Promise<void> } {
  const stats = newStats();
  const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });
  const pending = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void }>();
  let nextId = 1;
  let broken = false;
  let fallback: TimedSolver | null = null;

  worker.onerror = (event) => {
    event.preventDefault();
    if (broken) return;
    broken = true;
    console.warn("Solver worker failed to start; solving on the page instead.", event.message);
    for (const p of pending.values()) p.reject(new Error("Solver worker failed"));
    pending.clear();
  };

  worker.onmessage = (event: MessageEvent<Reply>) => {
    const reply = event.data;
    const p = pending.get(reply.id);
    if (!p) return;
    pending.delete(reply.id);
    if (reply.error) p.reject(new Error(reply.error));
    else p.resolve(reply);
  };

  function send(msg: { type: "init" } | { type: "solve"; state: CubeState }): Promise<Reply> {
    if (broken) return Promise.reject(new Error("Solver worker failed"));
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, ...msg });
    });
  }

  let initPromise: Promise<void> | null = null;
  function init() {
    initPromise ??= send({ type: "init" }).then(
      (r) => {
        stats.initMs = r.ms;
      },
      (e) => {
        if (!broken) throw e;
      },
    );
    return initPromise;
  }

  return {
    stats,
    init,
    async solve(state: CubeState) {
      if (!broken) {
        try {
          await init();
          const reply = await send({ type: "solve", state });
          record(stats, reply.ms);
          return reply.moves ?? "";
        } catch (e) {
          if (!broken) throw e;
        }
      }
      fallback ??= createLocalSolver();
      return fallback.solve(state);
    },
  };
}

let shared: TimedSolver | null = null;

/** One solver per page (or per Node process). */
export function getSolver(): TimedSolver {
  shared ??= typeof window !== "undefined" && typeof Worker !== "undefined" ? createWorkerSolver() : createLocalSolver();
  return shared;
}
