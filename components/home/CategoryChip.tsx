import { CATEGORIES, type CategoryKey } from "@/lib/items";
import { styles } from "./styles";

/** The category as a cube sticker. In colour-blind mode its icon shows too. */
export default function CategoryChip({ category }: { category: CategoryKey }) {
  const { label, colour, icon } = CATEGORIES[category];
  return (
    <span className={`${styles.chip} ${styles[colour]}`}>
      <span className={styles.cbIcon} aria-hidden="true">
        {icon}
      </span>
      {label}
    </span>
  );
}
