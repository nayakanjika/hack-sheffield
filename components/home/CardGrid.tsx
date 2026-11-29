import Link from "next/link";
import { CATEGORIES, type CategoryFilter } from "@/lib/categories";
import { filterItems, type Item } from "@/lib/items";
import ItemCard from "./ItemCard";
import { styles } from "./styles";

interface Props {
  /** Every item (null while loading); the grid filters and sorts them itself. */
  items: Item[] | null;
  /** Category to show, "all" or "emergency". Emergencies first, then nearest deadline. */
  filter?: CategoryFilter;
  onOpen: (item: Item, opener: HTMLButtonElement) => void;
}

/** 1 column on phones, 2 on tablets, 3 on desktop (beside the sidebar). The page scrolls for more. */
export default function CardGrid({ items, filter = "all", onOpen }: Props) {
  if (items === null) return <p className={styles.muted}>Loading your letters…</p>;

  const shown = filterItems(items, filter);
  if (shown.length === 0) {
    if (filter === "all") {
      return <p className={styles.empty}>No letters yet. Press Scan to add your first one.</p>;
    }
    if (filter === "emergency") {
      return (
        <div className={styles.empty}>
          <p>
            <strong>Nothing needs attention right now.</strong> Letters that have expired or need action soon will show up here.
          </p>
          <p>
            <Link href="/home" scroll={false}>
              Show all letters
            </Link>
          </p>
        </div>
      );
    }
    const label = CATEGORIES[filter].label;
    return (
      <div className={styles.empty}>
        <p>
          <strong>Nothing in {label} right now.</strong> When you scan a letter about {label.toLowerCase()}, it
          will show up here.
        </p>
        <p>
          <Link href="/home" scroll={false}>
            Show all letters
          </Link>
        </p>
      </div>
    );
  }

  return (
    <ul className={styles.grid}>
      {shown.map((item) => (
        <li key={item.id}>
          <ItemCard item={item} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}
