import { CATEGORIES, formatDeadline, type Item } from "@/lib/items";
import CategoryChip from "./CategoryChip";
import DeadlineBadge from "./DeadlineBadge";
import { styles } from "./styles";

interface Props {
  item: Item;
  onOpen: (item: Item, opener: HTMLButtonElement) => void;
}

// Item text may come from scanned letters: rendered as plain React text only.
export default function ItemCard({ item, onOpen }: Props) {
  const colour = CATEGORIES[item.category].colour;
  return (
    <button
      type="button"
      className={styles.card}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(item, event.currentTarget)}
    >
      <span className={`${styles.strip} ${styles.pattern} ${styles[colour]}`} aria-hidden="true" />
      <span className={styles.cardBody}>
        <CategoryChip category={item.category} />
        <span className={styles.cardTitle}>{item.title}</span>
        <span className={styles.cardDeadline}>
          <span className={styles.due}>
            <span className="visually-hidden">Deadline: </span>
            {formatDeadline(item.deadline, "short")}
          </span>
          <DeadlineBadge deadline={item.deadline} />
        </span>
      </span>
    </button>
  );
}
