"use client";

import { useId, useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { updateItem, type Item, type ItemPatch } from "@/lib/items";
import { EyeIcon } from "./icons";
import { styles } from "./styles";

interface Props {
  item: Item;
  onSaved: (item: Item) => void;
}

/** In the user's own item modal: what (if anything) their carer sees, and whether it's done. */
export default function ItemCarerControls({ item, onSaved }: Props) {
  const summaryId = useId();
  const hintId = useId();
  const [draft, setDraft] = useState(item.carerSummary ?? "");
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: "", error: false });

  /** Updates straight away, then saves; puts it back if the save fails. */
  async function save(patch: ItemPatch, done: string) {
    const before = item;
    onSaved({ ...item, ...patch });
    try {
      onSaved(await updateItem(item.id, patch));
      setStatus({ text: done, error: false });
    } catch {
      onSaved(before);
      setStatus({ text: "Couldn't save. Check your connection and try again.", error: true });
    }
  }

  const fallback = CATEGORIES[item.category].carerLabel;

  return (
    <section className={styles.carerControls} aria-labelledby={`${summaryId}-h`}>
      <h3 id={`${summaryId}-h`} className={styles.label}>
        Carer and status
      </h3>

      <label className={styles.switchRow}>
        <span className={styles.switchLabel}>
          <EyeIcon className={styles.badgeIcon} />
          Share with carer
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={item.sharedWithCarer}
          onChange={(event) =>
            void save(
              { sharedWithCarer: event.target.checked },
              event.target.checked ? "Your carer can now see this." : "Your carer can no longer see this.",
            )
          }
        />
      </label>

      {item.sharedWithCarer && (
        <div className={styles.field}>
          <label htmlFor={summaryId}>What your carer sees</label>
          <input
            id={summaryId}
            type="text"
            maxLength={40}
            value={draft}
            placeholder={fallback}
            aria-describedby={hintId}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => {
              if (draft !== (item.carerSummary ?? "")) void save({ carerSummary: draft }, "Saved.");
            }}
          />
          <p id={hintId} className={`${styles.muted} ${styles.small}`}>
            A few words, like &ldquo;Bill due&rdquo;. Leave it empty to show &ldquo;{fallback}&rdquo;. Your carer
            never sees the letter, names, numbers or amounts.
          </p>
        </div>
      )}

      <label className={styles.switchRow}>
        <span className={styles.switchLabel}>Done</span>
        <input
          type="checkbox"
          role="switch"
          checked={item.status === "done"}
          onChange={(event) =>
            void save({ status: event.target.checked ? "done" : "todo" }, event.target.checked ? "Marked as done." : "Marked as to do.")
          }
        />
      </label>

      <p role="status" aria-live="polite" className={status.error ? styles.error : styles.muted}>
        {status.error && "Error: "}
        {status.text}
      </p>
    </section>
  );
}
