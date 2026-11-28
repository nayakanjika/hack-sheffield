import type { Item } from "@/lib/items";
import ItemCard from "./ItemCard";
import { styles } from "./styles";

interface Props {
  items: Item[] | null;
  onOpen: (item: Item, opener: HTMLButtonElement) => void;
}

/** 1 column on phones, 2 on tablets, 4 on desktop. The page scrolls when there are more cards. */
export default function CardGrid({ items, onOpen }: Props) {
  if (items === null) return <p className={styles.muted}>Loading your letters…</p>;
  if (items.length === 0) return <p className={styles.empty}>No letters yet. Press Scan to add your first one.</p>;
  return (
    <ul className={styles.grid}>
      {items.map((item) => (
        <li key={item.id}>
          <ItemCard item={item} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}
