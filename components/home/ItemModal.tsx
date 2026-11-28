"use client";

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CATEGORIES, formatDeadline, isEmergency, urgency, urgencyLabel, type Item } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import EmergencyBadge from "./EmergencyBadge";
import { CloseIcon } from "./icons";
import { styles } from "./styles";

interface Props {
  item: Item | null;
  onClose: () => void;
  /** Room for more fields later (sender, reference, actions…), shown after the description. */
  extraFields?: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Item text may come from scanned letters: rendered as plain React text only.
export default function ItemModal({ item, onClose, extraFields }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Open as a modal (dims and inerts the page) whenever there's an item; close otherwise.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) dialog.showModal();
    if (!item && dialog.open) dialog.close();
  }, [item]);

  // Keep Tab and Shift+Tab inside the modal.
  function trapFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const colour = item ? CATEGORIES[item.category].colour : "white";
  const level = item ? urgency(item) : "later";
  const emergency = item ? isEmergency(item) : false;
  const dueLabel = item ? urgencyLabel(item.deadline) : null;

  return (
    <dialog
      ref={dialogRef}
      className={`${styles.modal} ${emergency ? styles.modalEmergency : ""}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault(); // Esc: let React state close it, so it stays in sync
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose(); // the backdrop, not the content
      }}
      onKeyDown={trapFocus}
    >
      {item && (
        <>
          <div className={`${styles.modalStrip} ${styles.pattern} ${styles[colour]}`} aria-hidden="true" />
          <div className={styles.modalBody}>
            <button type="button" className={styles.closeButton} aria-label="Close" onClick={onClose} autoFocus>
              <CloseIcon />
            </button>

            <h2 id={titleId} className={styles.modalTitle}>
              {item.title}
            </h2>

            <div className={styles.cardTags}>
              {emergency && <EmergencyBadge />}
              <CategoryChip category={item.category} />
            </div>

            {item.summaryWords.length > 0 && (
              <section className={styles.section} aria-label="Summary">
                <ul className={styles.tags}>
                  {item.summaryWords.map((word) => (
                    <li key={word} className={styles.tag}>
                      {word}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className={styles.section}>
              <h3 className={styles.label}>Deadline</h3>
              <p
                className={`${styles.deadlineBox} ${level === "later" ? styles.plain : styles[level]}`}
              >
                <time dateTime={item.deadline}>{formatDeadline(item.deadline, "long")}</time>
                {dueLabel && <span>· {dueLabel}</span>}
              </p>
            </section>

            <section className={styles.section}>
              <h3 className={styles.label}>Description</h3>
              <p className={styles.description}>{item.description}</p>
            </section>

            {extraFields}
          </div>
        </>
      )}
    </dialog>
  );
}
