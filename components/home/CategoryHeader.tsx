import { CATEGORIES, type CategoryFilter } from "@/lib/categories";
import { styles } from "./styles";

interface Props {
  filter: CategoryFilter;
  /** Items shown (null while loading). */
  count: number | null;
}

/** "Money · 3 items" above the grid, with the category's sticker. Announced politely when it changes. */
export default function CategoryHeader({ filter, count }: Props) {
  const category = filter === "all" ? null : CATEGORIES[filter];
  const label = category ? category.label : "All letters";
  return (
    <div aria-live="polite" className={styles.catHeader}>
      <h2 className={styles.heading}>
        {category && (
          <span className={`${styles.sticker} ${styles.stickerLarge} ${styles.pattern} ${styles[category.colour]}`} aria-hidden="true">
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
