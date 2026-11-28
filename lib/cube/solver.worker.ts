// Web Worker: runs the cubejs solver off the main thread.
// Messages in:  { id, type: "init" } | { id, type: "solve", state }
// Messages out: { id, moves?, ms, error? }
import Cube from "cubejs";
import type { CubeState } from "./types";

type Request = { id: number; type: "init" } | { id: number; type: "solve"; state: CubeState };

let ready = false;

function init() {
  if (ready) return;
  Cube.initSolver();
  ready = true;
}

self.onmessage = (event: MessageEvent<Request>) => {
  const req = event.data;
  const start = performance.now();
  try {
    init();
    const moves = req.type === "solve" ? new Cube(req.state).solve() : undefined;
    self.postMessage({ id: req.id, moves, ms: performance.now() - start });
  } catch (err) {
    self.postMessage({ id: req.id, error: String(err), ms: performance.now() - start });
  }
};
