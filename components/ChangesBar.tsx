"use client";

import { useEffect, useState } from "react";
import { flushSync, onEntries, syncStatus } from "@/lib/letters";

/** "Change ready" badge + Play: shows while there are cube twists not yet played (unsynced). */
export default function ChangesBar() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () => void syncStatus().then((s) => setCount(s.unsyncedCount));
    refresh();
    return onEntries(refresh);
  }, []);

  if (count === 0) return null;
  return (
    <div className="change-ready">
      <p className="badge">
        <span aria-hidden="true">⟳</span> {count === 1 ? "Change ready" : "Changes ready"}
      </p>
      {/* Play hands the pending twists on (flushSync). TODO: animate them on Person 4's CubeWall. */}
      <button type="button" onClick={() => void flushSync()}>
        Play change
      </button>
    </div>
  );
}
