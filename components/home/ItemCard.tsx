import { CATEGORIES, formatDeadline, isEmergency, urgency, type Item } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import DeadlineBadge from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import { styles } from "./styles";

interface Props {
  item: Item;
  onOpen: (item: Item, opener: HTMLButtonElement) => void;
  /** Carer default: the short summary (letter type) instead of the sender's name. */
  compact?: boolean;
}

// Letter text comes from scanned letters: rendered as plain React text only.
export default function ItemCard({ item, onOpen, compact = false }: Props) {
  const colour = CATEGORIES[item.category].colour;
  const emergency = isEmergency(item);
  const done = item.status === "done";
  return (
    <button
      type="button"
      className={`${styles.card} ${emergency ? styles.cardEmergency : ""} ${done ? styles.cardDone : ""}`}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(item, event.currentTarget)}
    >
      <span className={`${styles.strip} ${styles.pattern} ${styles[colour]}`} aria-hidden="true" />
      <span className={styles.cardBody}>
        <span className={styles.cardTags}>
          {emergency && <EmergencyBadge deadline={item.deadline} />}
          <CategoryChip category={item.category} />
          {done && <span className={`${styles.badge} ${styles.doneBadge}`}>Done</span>}
          {!compact && !item.read && <span className={`${styles.badge} ${styles.newBadge}`}>New</span>}
        </span>
        <span className={styles.cardTitle}>{compact ? item.letterType : item.title}</span>
        {!compact && <span className={styles.muted}>{item.letterType}</span>}
        <span className={styles.cardDeadline}>
          <span className={styles.due}>
            <span className="visually-hidden">Deadline: </span>
            {formatDeadline(item.deadline, "short")}
          </span>
          <DeadlineBadge deadline={item.deadline} level={urgency(item)} done={done} />
        </span>
      </span>
    </button>
  );
}
