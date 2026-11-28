"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { CATEGORY_LIST, type CategoryFilter, type CubeColour } from "@/lib/categories";
import { styles } from "./styles";

interface Props {
  filter: CategoryFilter;
  counts: Partial<Record<CategoryFilter, number>>;
}

interface Entry {
  id: CategoryFilter;
  label: string;
  colour: CubeColour | null; // null = "All"
  icon: string;
}

const ENTRIES: Entry[] = [{ id: "all", label: "All", colour: null, icon: "▦" }, ...CATEGORY_LIST];

function hrefFor(id: CategoryFilter) {
  return id === "all" ? "/home" : `/home?category=${id}`;
}

/** "All" sticker: a tiny 2x2 cube face, so it still reads as "every colour". */
function AllSticker() {
  return (
    <span className={`${styles.sticker} ${styles.stickerAll}`} aria-hidden="true">
      <span className={styles.red} />
      <span className={styles.blue} />
      <span className={styles.yellow} />
      <span className={styles.green} />
    </span>
  );
}

/**
 * Category filter. Desktop: a sidebar on the right. Tablet and phone: a scrolling row of chips.
 * Keyboard: Tab reaches the active category; arrow keys (and Home / End) move between categories;
 * Enter selects. The choice lives in the URL (?category=…), so refresh and Back both work.
 */
export default function CategorySidebar({ filter, counts }: Props) {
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
          const fill = active ? (entry.colour ? styles[entry.colour] : styles.catActiveAll) : "";
          return (
            <li key={entry.id}>
              <Link
                ref={(el) => {
                  linkRefs.current[index] = el;
                }}
                href={hrefFor(entry.id)}
                scroll={false}
                aria-current={active ? "page" : undefined}
                tabIndex={active ? 0 : -1}
                className={`${styles.catLink} ${active ? styles.catActive : ""} ${fill}`}
                onKeyDown={(event) => onKeyDown(event, index)}
              >
                {entry.colour ? (
                  <span className={`${styles.sticker} ${styles.pattern} ${styles[entry.colour]}`} aria-hidden="true" />
                ) : (
                  <AllSticker />
                )}
                <span className={styles.catIcon} aria-hidden="true">
                  {entry.icon}
                </span>
                <span className={styles.catLabel}>{entry.label}</span>
                <span className={styles.catCount}>
                  {count}
                  <span className="visually-hidden">{count === 1 ? " item" : " items"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
