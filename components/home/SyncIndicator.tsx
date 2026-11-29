"use client";

import { useSyncExternalStore } from "react";
import { getSyncState, subscribeSyncState, type SyncState } from "@/lib/syncScheduler";
import { styles } from "./styles";

const TEXT: Record<SyncState, string> = {
  synced: "Synced",
  pending: "Changes waiting",
  syncing: "Syncing…",
  offline: "Offline: will sync later",
  error: "Sync failed: retrying",
};

const ICON: Record<SyncState, string> = {
  synced: "✓",
  pending: "•",
  syncing: "↻",
  offline: "⦸",
  error: "!",
};

/** Small backup status beside the settings button: synced / syncing / offline. Words, not just colour. */
export default function SyncIndicator() {
  const state = useSyncExternalStore(subscribeSyncState, getSyncState, () => "synced" as SyncState);
  return (
    <p
      role="status"
      aria-live="polite"
      className={`${styles.syncPill} ${state === "error" ? styles.syncError : state === "synced" ? styles.syncOk : ""}`}
    >
      <span aria-hidden="true">{ICON[state]}</span>
      <span>
        <span className="visually-hidden">Backup: </span>
        {TEXT[state]}
      </span>
    </p>
  );
}
