"use client";

import { useId } from "react";
import { CATEGORIES } from "@/lib/categories";
import type { CarerItem } from "@/lib/carer/types";
import { carerUrgency } from "./CarerItemCard";
import CategoryChip from "./CategoryChip";
import { DeadlineBox } from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import ModalShell from "./ModalShell";
import { styles } from "./styles";

interface Props {
  item: CarerItem | null;
  onClose: () => void;
  firstName: string;
}

/** Read-only details for a carer: only the carer-safe fields a CarerItem has. */
export default function CarerItemModal({ item, onClose, firstName }: Props) {
  const titleId = useId();
  return (
    <ModalShell
      open={item !== null}
      onClose={onClose}
      labelledBy={titleId}
      colour={item ? CATEGORIES[item.category].colour : "white"}
      emergency={item?.emergency ?? false}
    >
      {item && (
        <>
          <h2 id={titleId} className={styles.modalTitle}>
            {item.summary}
          </h2>

          <div className={styles.cardTags}>
            {item.emergency && <EmergencyBadge />}
            <CategoryChip category={item.category} />
          </div>

          <section className={styles.section}>
            <h3 className={styles.label}>Deadline</h3>
            <DeadlineBox deadline={item.deadline} level={carerUrgency(item)} done={item.status === "done"} />
          </section>

          <section className={styles.section}>
            <h3 className={styles.label}>Status</h3>
            <p className={styles.statusLine}>{item.status === "done" ? "Done" : "To do"}</p>
          </section>

          <p className={`${styles.muted} ${styles.small}`}>
            This is all you can see. {firstName} keeps the letter itself private.
          </p>
        </>
      )}
    </ModalShell>
  );
}
