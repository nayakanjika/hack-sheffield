"use client";

import { useId, useState } from "react";
import { CATEGORIES, isEmergency, urgency, type Item } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import { DeadlineBox } from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import LetterDetails from "./LetterDetails";
import ModalShell from "./ModalShell";
import { styles } from "./styles";

interface Props {
  item: Item | null;
  onClose: () => void;
}

/**
 * Read-only details for a carer. Starts simple (type, deadline, urgency, status); "Show full letter"
 * shows everything. Both are in memory already: the scrambles open the whole box. The simple view
 * is for clarity, not secrecy.
 */
export default function CarerItemModal({ item, onClose }: Props) {
  const titleId = useId();
  const [full, setFull] = useState(false);
  return (
    <ModalShell
      open={item !== null}
      onClose={() => {
        setFull(false);
        onClose();
      }}
      labelledBy={titleId}
      colour={item ? CATEGORIES[item.category].colour : "blue"}
      emergency={item ? isEmergency(item) : false}
    >
      {item && (
        <>
          <h2 id={titleId} className={styles.modalTitle}>
            {full ? item.title : item.letterType}
          </h2>
          {full && <p className={styles.muted}>{item.letterType}</p>}

          <div className={styles.cardTags}>
            {isEmergency(item) && <EmergencyBadge deadline={item.deadline} />}
            <CategoryChip category={item.category} />
          </div>

          <section className={styles.section}>
            <h3 className={styles.label}>Deadline</h3>
            <DeadlineBox deadline={item.deadline} level={urgency(item)} done={item.status === "done"} />
          </section>

          <section className={styles.section}>
            <h3 className={styles.label}>Status</h3>
            <p className={styles.statusLine}>
              {item.archived ? "Archived" : item.status === "done" ? "Done" : "To do"}
              {!item.read && " · not read yet"}
            </p>
          </section>

          <button type="button" className={styles.secondaryButton} aria-expanded={full} onClick={() => setFull((v) => !v)}>
            {full ? "Show less" : "Show full letter"}
          </button>

          {full && <LetterDetails item={item} />}
        </>
      )}
    </ModalShell>
  );
}
