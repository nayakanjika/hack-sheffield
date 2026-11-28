"use client";

import { useId, type ReactNode } from "react";
import { CATEGORIES, isEmergency, urgency, type Item } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import { DeadlineBox } from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import ModalShell from "./ModalShell";
import { styles } from "./styles";

interface Props {
  item: Item | null;
  onClose: () => void;
  /** Room for more fields (e.g. carer sharing controls), shown after the description. */
  extraFields?: ReactNode;
}

// Item text may come from scanned letters: rendered as plain React text only.
export default function ItemModal({ item, onClose, extraFields }: Props) {
  const titleId = useId();
  return (
    <ModalShell
      open={item !== null}
      onClose={onClose}
      labelledBy={titleId}
      colour={item ? CATEGORIES[item.category].colour : "white"}
      emergency={item ? isEmergency(item) : false}
    >
      {item && (
        <>
          <h2 id={titleId} className={styles.modalTitle}>
            {item.title}
          </h2>

          <div className={styles.cardTags}>
            {isEmergency(item) && <EmergencyBadge />}
            <CategoryChip category={item.category} />
            {item.status === "done" && <span className={`${styles.badge} ${styles.doneBadge}`}>Done</span>}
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
            <DeadlineBox deadline={item.deadline} level={urgency(item)} />
          </section>

          <section className={styles.section}>
            <h3 className={styles.label}>Description</h3>
            <p className={styles.description}>{item.description}</p>
          </section>

          {extraFields}
        </>
      )}
    </ModalShell>
  );
}
