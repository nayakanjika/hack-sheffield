"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { CATEGORIES, parseCategory } from "@/lib/categories";
import { countByCategory, daysUntil, filterItems, isEmergency, type Item } from "@/lib/items";
import CarerItemModal from "./CarerItemModal";
import CategoryHeader from "./CategoryHeader";
import CategorySidebar from "./CategorySidebar";
import { ShieldIcon, WarningIcon } from "./icons";
import ItemCard from "./ItemCard";
import { styles } from "./styles";

/** Due in the next 7 days, not done, and not already in the "Needs attention soon" section. */
function upcomingThisWeek(items: Item[]): Item[] {
  return items
    .filter((item) => {
      const days = daysUntil(item.deadline);
      return !item.archived && !isEmergency(item) && item.status !== "done" && days !== null && days >= 0 && days <= 7;
    })
    .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
}

function dueInWords(deadline: string | null) {
  const days = daysUntil(deadline);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

interface Props {
  /** Letters opened from the scrambles. Held only in the parent's React state. */
  items: Item[];
  /** Forget everything: the parent drops the letters from memory. */
  onClose: () => void;
}

/** Read-only view of someone's letters. No changes, no filing, no sync. */
export default function CarerDashboard({ items, onClose }: Props) {
  const filter = parseCategory(useSearchParams().get("category"));
  const [selected, setSelected] = useState<Item | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  function open(item: Item, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setSelected(item);
  }
  function close() {
    setSelected(null);
    requestAnimationFrame(() => openerRef.current?.focus());
  }

  const emergencies = filterItems(items, "emergency");
  const upcoming = upcomingThisWeek(items);
  const shown = filterItems(items, filter);

  return (
    <>
      <div className={styles.carerBanner}>
        <ShieldIcon className={styles.bannerIcon} />
        <div className={styles.bannerText}>
          <h1 className={styles.bannerTitle}>Carer view — viewing shared letters</h1>
          <p className={styles.small}>
            Read-only. Nothing is saved on this device: the letters go when you close them or log out.
          </p>
        </div>
        <button type="button" className={styles.bannerButton} onClick={onClose}>
          Close letters
        </button>
      </div>

      <section aria-labelledby="carer-emergency" className={styles.carerSection}>
        <h2 id="carer-emergency" className={styles.subheading}>
          <WarningIcon className={styles.badgeIcon} /> Needs attention soon
          {emergencies.length > 0 && <span className={`${styles.catCount} ${styles.countUrgent}`}>{emergencies.length}</span>}
        </h2>
        {emergencies.length === 0 ? (
          <p className={styles.empty}>Nothing needs attention right now.</p>
        ) : (
          <ul className={styles.grid}>
            {emergencies.map((item) => (
              <li key={item.id}>
                <ItemCard item={item} onOpen={open} compact />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="carer-upcoming" className={styles.carerSection}>
        <h2 id="carer-upcoming" className={styles.subheading}>
          Upcoming this week
        </h2>
        {upcoming.length === 0 ? (
          <p className={styles.muted}>Nothing else due in the next 7 days.</p>
        ) : (
          <ul className={styles.upcomingList}>
            {upcoming.map((item) => (
              <li key={item.id}>
                <button type="button" className={styles.upcomingRow} aria-haspopup="dialog" onClick={(e) => open(item, e.currentTarget)}>
                  <span className={`${styles.sticker} ${styles.pattern} ${styles[CATEGORIES[item.category].colour]}`} aria-hidden="true" />
                  <span className={styles.upcomingSummary}>{item.letterType}</span>
                  <span className={(daysUntil(item.deadline) ?? 99) <= 3 ? `${styles.badge} ${styles.soon}` : styles.due}>
                    {dueInWords(item.deadline)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={styles.browse}>
        <div className={styles.browseSide}>
          <CategorySidebar filter={filter} counts={countByCategory(items)} basePath="/carer" />
        </div>
        <section className={styles.browseMain} aria-label="Letters">
          <CategoryHeader filter={filter} count={shown.length} />
          {shown.length === 0 ? (
            <p className={styles.empty}>No letters here.</p>
          ) : (
            <ul className={styles.grid}>
              {shown.map((item) => (
                <li key={item.id}>
                  <ItemCard item={item} onOpen={open} compact />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <CarerItemModal item={selected} onClose={close} />
    </>
  );
}
