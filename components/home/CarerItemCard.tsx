import { CATEGORIES } from "@/lib/categories";
import type { CarerItem } from "@/lib/carer/types";
import { formatDeadline, urgency } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import DeadlineBadge from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import { styles } from "./styles";

/** Urgency for a CarerItem: the server already worked out "emergency" (urgent or overdue). */
export function carerUrgency(item: CarerItem) {
  return urgency({ urgent: item.emergency, deadline: item.deadline, status: item.status });
}

interface Props {
  item: CarerItem;
  onOpen: (item: CarerItem, opener: HTMLButtonElement) => void;
}

/** A carer's card: carer-safe fields only (it never has anything else to show). */
export default function CarerItemCard({ item, onOpen }: Props) {
  const colour = CATEGORIES[item.category].colour;
  const done = item.status === "done";
  return (
    <button
      type="button"
      className={`${styles.card} ${item.emergency ? styles.cardEmergency : ""} ${done ? styles.cardDone : ""}`}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(item, event.currentTarget)}
    >
      <span className={`${styles.strip} ${styles.pattern} ${styles[colour]}`} aria-hidden="true" />
      <span className={styles.cardBody}>
        <span className={styles.cardTags}>
          {item.emergency && <EmergencyBadge />}
          <CategoryChip category={item.category} />
          {done && <span className={`${styles.badge} ${styles.doneBadge}`}>Done</span>}
        </span>
        <span className={styles.cardTitle}>{item.summary}</span>
        <span className={styles.cardDeadline}>
          <span className={styles.due}>
            <span className="visually-hidden">Deadline: </span>
            {formatDeadline(item.deadline, "short")}
          </span>
          <DeadlineBadge deadline={item.deadline} level={carerUrgency(item)} done={done} />
        </span>
      </span>
    </button>
  );
}
