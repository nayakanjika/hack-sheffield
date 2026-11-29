"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { CATEGORY_LIST, type CategoryFilter } from "@/lib/categories";
import { WarningIcon } from "./icons";
import { styles } from "./styles";

interface Props {
  filter: CategoryFilter;
  counts: Partial<Record<CategoryFilter, number>>;
  /** Page the links point at: "/home" for the user, "/carer" for a carer. */
  basePath?: string;
}

interface Entry {
  id: CategoryFilter;
  label: string;
  /** Class from styles for the colour square and the active fill (null = "All"). */
  fill: string | null;
  icon: string | null;
}

const ENTRIES: Entry[] = [
  { id: "emergency", label: "Needs attention soon", fill: styles.urgent, icon: null },
  { id: "all", label: "All", fill: null, icon: "▦" },
  ...CATEGORY_LIST.map((c) => ({ id: c.id, label: c.label, fill: styles[c.colour], icon: c.icon })),
];

function hrefFor(basePath: string, id: CategoryFilter) {
  return id === "all" ? basePath : `${basePath}?category=${id}`;
}

/** "All" sticker: a tiny 2x2 face of category colours. */
function AllSticker() {
  return (
    <span className={`${styles.sticker} ${styles.stickerAll}`} aria-hidden="true">
      <span className={styles.teal} />
      <span className={styles.rose} />
      <span className={styles.purple} />
      <span className={styles.amber} />
    </span>
  );
}

/**
 * Category filter. Desktop: a sidebar on the right. Tablet and phone: a scrolling row of chips.
 * Keyboard: Tab reaches the active entry; arrow keys (and Home / End) move between entries;
 * Enter selects. The choice lives in the URL (?category=…), so refresh and Back both work.
 */
export default function CategorySidebar({ filter, counts, basePath = "/home" }: Props) {
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLAnchorElement>, index: number) {
    const last = ENTRIES.length - 1;
    const next =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? (index + 1) % ENTRIES.length
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? (index - 1 + ENTRIES.length) % ENTRIES.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const target = linkRefs.current[next];
    target?.focus();
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <nav aria-label="Categories" className={styles.catNav}>
      <ul className={styles.catList}>
        {ENTRIES.map((entry, index) => {
          const active = entry.id === filter;
          const count = counts[entry.id] ?? 0;
          const isEmergency = entry.id === "emergency";
          const activeFill = active ? (entry.fill ?? styles.catActiveAll) : "";
          return (
            <li key={entry.id} className={isEmergency ? styles.catEmergencyItem : undefined}>
              <Link
                ref={(el) => {
                  linkRefs.current[index] = el;
                }}
                href={hrefFor(basePath, entry.id)}
                scroll={false}
                aria-current={active ? "page" : undefined}
                tabIndex={active ? 0 : -1}
                className={`${styles.catLink} ${active ? styles.catActive : ""} ${activeFill}`}
                onKeyDown={(event) => onKeyDown(event, index)}
              >
                {entry.fill ? (
                  <span className={`${styles.sticker} ${styles.pattern} ${entry.fill}`} aria-hidden="true" />
                ) : (
                  <AllSticker />
                )}
                <span className={styles.catIcon} aria-hidden="true">
                  {isEmergency ? <WarningIcon className={styles.badgeIcon} /> : entry.icon}
                </span>
                <span className={styles.catLabel}>{entry.label}</span>
                {/* "Needs attention soon" hides its count at zero; categories always show theirs. */}
                {!(isEmergency && count === 0) && (
                  <span className={`${styles.catCount} ${isEmergency ? styles.countUrgent : ""}`}>
                    {count}
                    <span className="visually-hidden">{count === 1 ? " item" : " items"}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
