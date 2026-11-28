import { CATEGORIES, formatDeadline, isEmergency, urgency, type Item } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import DeadlineBadge from "./DeadlineBadge";
import EmergencyBadge from "./EmergencyBadge";
import { EyeIcon } from "./icons";
import { styles } from "./styles";

interface Props {
  item: Item;
  onOpen: (item: Item, opener: HTMLButtonElement) => void;
}

// Item text may come from scanned letters: rendered as plain React text only.
export default function ItemCard({ item, onOpen }: Props) {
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
          {emergency && <EmergencyBadge />}
          <CategoryChip category={item.category} />
          {done && <span className={`${styles.badge} ${styles.doneBadge}`}>Done</span>}
        </span>
        <span className={styles.cardTitle}>{item.title}</span>
        <span className={styles.cardDeadline}>
          <span className={styles.due}>
            <span className="visually-hidden">Deadline: </span>
            {formatDeadline(item.deadline, "short")}
          </span>
          <DeadlineBadge deadline={item.deadline} level={urgency(item)} done={done} />
          {item.sharedWithCarer && (
            <span className={styles.sharedMark} title="Visible to carer">
              <EyeIcon className={styles.badgeIcon} />
              <span className="visually-hidden">Visible to carer</span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
