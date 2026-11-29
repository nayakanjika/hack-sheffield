import { CATEGORIES, type CategoryFilter } from "@/lib/categories";
import { WarningIcon } from "./icons";
import { styles } from "./styles";

interface Props {
  filter: CategoryFilter;
  /** Items shown (null while loading). */
  count: number | null;
}

/** "Money · 3 items" above the grid, with the filter's colour square. Announced politely when it changes. */
export default function CategoryHeader({ filter, count }: Props) {
  const category = filter === "all" || filter === "emergency" ? null : CATEGORIES[filter];
  const label = filter === "emergency" ? "Needs attention soon" : category ? category.label : "All letters";
  return (
    <div aria-live="polite" className={styles.catHeader}>
      <h2 className={styles.heading}>
        {filter === "emergency" && (
          <span className={`${styles.sticker} ${styles.stickerLarge} ${styles.urgent}`} aria-hidden="true">
            <WarningIcon className={styles.badgeIcon} />
          </span>
        )}
        {category && (
          <span
            className={`${styles.sticker} ${styles.stickerLarge} ${styles.pattern} ${styles[category.colour]}`}
            aria-hidden="true"
          >
            <span className={styles.cbIcon}>{category.icon}</span>
          </span>
        )}
        <span>
          {label}
          {count !== null && (
            <span className={styles.catHeaderCount}>
              {" · "}
              {count === 1 ? "1 item" : `${count} items`}
            </span>
          )}
        </span>
      </h2>
    </div>
  );
}
