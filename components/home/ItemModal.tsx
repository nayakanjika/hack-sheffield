"use client";

import { useId, useState } from "react";
import { CATEGORY_LIST } from "@/lib/categories";
import type { Change } from "@/lib/cube/types";
import { CATEGORIES, isEmergency, urgency, type Item } from "@/lib/items";
import type { DrawerKey } from "@/lib/types";
import CategoryChip from "./CategoryChip";
import { DeadlineBox } from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import LetterDetails from "./LetterDetails";
import ModalShell from "./ModalShell";
import { styles } from "./styles";

interface Props {
  item: Item | null;
  onClose: () => void;
  /** Sends a change to the box (applyChange). Moving takes a drawer; the page finds its folder. */
  onChange: (item: Item, change: Exclude<Change, { type: "move" }> | { type: "moveTo"; drawer: DrawerKey }) => Promise<void>;
}

// Letter text comes from scanned letters: rendered as plain React text only.
export default function ItemModal({ item, onClose, onChange }: Props) {
  const titleId = useId();
  const moveId = useId();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: "", error: false });
  const [drawer, setDrawer] = useState<DrawerKey | "">("");
  // A to-do tick shows straight away; the box catches up (cube solving takes a moment).
  const [pendingTick, setPendingTick] = useState<{ nodeId: number; index: number; done: boolean } | null>(null);

  async function run(change: Parameters<Props["onChange"]>[1], done: string) {
    if (!item) return;
    setBusy(true);
    try {
      await onChange(item, change);
      setStatus({ text: done, error: false });
    } catch {
      setStatus({ text: "Couldn't save that. Try again.", error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell
      open={item !== null}
      onClose={() => {
        setStatus({ text: "", error: false });
        setDrawer("");
        onClose();
      }}
      labelledBy={titleId}
      colour={item ? CATEGORIES[item.category].colour : "blue"}
      emergency={item ? isEmergency(item) : false}
    >
      {item && (
        <>
          <h2 id={titleId} className={styles.modalTitle}>
            {item.title}
          </h2>
          <p className={styles.muted}>{item.letterType}</p>

          <div className={styles.cardTags}>
            {isEmergency(item) && <EmergencyBadge deadline={item.deadline} />}
            <CategoryChip category={item.category} />
            {item.archived && <span className={`${styles.badge} ${styles.doneBadge}`}>Archived</span>}
          </div>

          <section className={styles.section}>
            <h3 className={styles.label}>Deadline</h3>
            <DeadlineBox deadline={item.deadline} level={urgency(item)} done={item.status === "done"} />
          </section>

          <LetterDetails
            item={
              pendingTick?.nodeId === item.nodeId
                ? { ...item, todosDone: item.todosDone.map((d, i) => (i === pendingTick.index ? pendingTick.done : d)) }
                : item
            }
            busy={busy}
            onToggleTodo={(index, done) => {
              setPendingTick({ nodeId: item.nodeId, index, done });
              void run({ type: "todo", index, done }, done ? "Ticked." : "Unticked.").finally(() => setPendingTick(null));
            }}
          />

          <section className={styles.carerControls} aria-label="Letter actions">
            <div className={styles.actionRow}>
              {!item.read && (
                <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void run({ type: "read" }, "Marked as read.")}>
                  Mark as read
                </button>
              )}
              {!item.archived && (
                <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void run({ type: "archive" }, "Archived.")}>
                  Archive
                </button>
              )}
            </div>
            <div className={styles.moveRow}>
              <label htmlFor={moveId}>Move to</label>
              <select id={moveId} value={drawer} onChange={(event) => setDrawer(event.target.value as DrawerKey | "")}>
                <option value="">Choose a drawer</option>
                {CATEGORY_LIST.filter((c) => c.id !== item.category).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={busy || !drawer}
                onClick={() => drawer && void run({ type: "moveTo", drawer }, `Moved to ${CATEGORIES[drawer].label}.`)}
              >
                Move
              </button>
            </div>
            <p role="status" aria-live="polite" className={status.error ? styles.error : styles.muted}>
              {status.error && "Error: "}
              {status.text}
            </p>
          </section>
        </>
      )}
    </ModalShell>
  );
}
