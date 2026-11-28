"use client";

import { useEffect, useSyncExternalStore } from "react";
import { processQueue } from "@/lib/queue";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Shows an "Offline" banner, and scans queued photos when the connection comes back. */
export default function Connectivity() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    const onOnline = () => void processQueue().catch(console.error);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return online ? null : (
    <p role="status" className="offline-banner">
      Offline
    </p>
  );
}
