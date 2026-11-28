"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CATEGORIES, parseCategory } from "@/lib/categories";
import type { CarerItem, CarerLinkedUser } from "@/lib/carer/types";
import { countByCategory, daysUntil, filterItems } from "@/lib/items";
import CarerItemCard from "./CarerItemCard";
import CarerItemModal from "./CarerItemModal";
import CategoryHeader from "./CategoryHeader";
import CategorySidebar from "./CategorySidebar";
import { ShieldIcon, WarningIcon } from "./icons";
import { styles } from "./styles";

const isEmergency = (item: CarerItem) => item.emergency;

/** Due in the next 7 days, not done, and not already in the Emergency section. */
function upcomingThisWeek(items: CarerItem[]): CarerItem[] {
  return items
    .filter((item) => {
      const days = daysUntil(item.deadline);
      return !item.emergency && item.status !== "done" && days !== null && days >= 0 && days <= 7;
    })
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
}

function dueInWords(deadline: string) {
  const days = daysUntil(deadline);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

/** First visit (or after access was removed): link with the 6-digit code from the user. */
function LinkForm({ onLinked, notice }: { onLinked: () => void; notice?: string }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const res = await fetch("/api/carer/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (res.ok) return onLinked();
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setError(body.error ?? "That didn't work. Try again.");
  }

  return (
    <section className={styles.placeholder} aria-labelledby={`${id}-h`}>
      <h1 id={`${id}-h`} className={styles.heading}>
        Link to someone
      </h1>
      {notice && <p role="status">{notice}</p>}
      <p>Ask the person you support for the 6-digit code on their User page.</p>
      <form className={styles.loginForm} onSubmit={submit} noValidate>
        <div className={styles.field}>
          <label htmlFor={`${id}-code`}>6-digit code</label>
          <input
            id={`${id}-code`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={7}
            className={styles.codeInput}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/[^\d ]/g, ""))}
          />
        </div>
        {error && (
          <p role="alert" className={styles.error}>
            Error: {error}
          </p>
        )}
        <button type="submit" className={styles.primaryButton}>
          Link
        </button>
      </form>
    </section>
  );
}

/** The carer's read-only view of one linked user. */
export default function CarerDashboard() {
  const filter = parseCategory(useSearchParams().get("category"));
  const [users, setUsers] = useState<CarerLinkedUser[] | null>(null);
  const [data, setData] = useState<{ firstName: string; items: CarerItem[] } | null>(null);
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<CarerItem | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const [reloads, setReloads] = useState(0); // bump after linking to fetch the list again

  useEffect(() => {
    let live = true;
    fetch("/api/carer/users", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ users: CarerLinkedUser[] }>;
      })
      .then((body) => live && setUsers(body.users))
      .catch(() => live && setUsers([]));
    return () => {
      live = false;
    };
  }, [reloads]);

  const userId = users?.[0]?.id;
  useEffect(() => {
    if (!userId) return;
    let live = true;
    fetch(`/api/carer/users/${encodeURIComponent(userId)}/items`, { cache: "no-store" }).then(async (res) => {
      if (!live) return;
      if (res.status === 403) {
        // Access was removed since the page loaded.
        setNotice("Your access was removed. Ask for a new code to link again.");
        setData(null);
        setUsers([]);
        return;
      }
      if (res.ok) {
        const body = (await res.json()) as { user: { firstName: string }; items: CarerItem[] };
        setData({ firstName: body.user.firstName, items: body.items });
      }
    });
    return () => {
      live = false;
    };
  }, [userId]);

  if (users === null) return <p className={styles.muted}>Loading…</p>;
  if (users.length === 0)
    return (
      <LinkForm
        notice={notice}
        onLinked={() => {
          setNotice("");
          setReloads((n) => n + 1);
        }}
      />
    );
  if (!data) return <p className={styles.muted}>Loading…</p>;

  function open(item: CarerItem, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setSelected(item);
  }
  function close() {
    setSelected(null);
    requestAnimationFrame(() => openerRef.current?.focus());
  }

  const emergencies = filterItems(data.items, "emergency", isEmergency);
  const upcoming = upcomingThisWeek(data.items);
  const shown = filterItems(data.items, filter, isEmergency);

  return (
    <>
      <div className={styles.carerBanner}>
        <ShieldIcon className={styles.bannerIcon} />
        <div>
          <h1 className={styles.bannerTitle}>Carer view — {data.firstName}</h1>
          <p className={styles.small}>Read-only. You see what&apos;s due and what&apos;s urgent, never the letters.</p>
        </div>
      </div>

      <section aria-labelledby="carer-emergency" className={styles.carerSection}>
        <h2 id="carer-emergency" className={styles.subheading}>
          <WarningIcon className={styles.badgeIcon} /> Emergency
          {emergencies.length > 0 && <span className={`${styles.catCount} ${styles.countUrgent}`}>{emergencies.length}</span>}
        </h2>
        {emergencies.length === 0 ? (
          <p className={styles.empty}>Nothing urgent right now.</p>
        ) : (
          <ul className={styles.grid}>
            {emergencies.map((item) => (
              <li key={item.id}>
                <CarerItemCard item={item} onOpen={open} />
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
                  <span className={styles.upcomingSummary}>{item.summary}</span>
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
          <CategorySidebar filter={filter} counts={countByCategory(data.items, isEmergency)} basePath="/carer-view" />
        </div>
        <section className={styles.browseMain} aria-label="Shared items">
          <CategoryHeader filter={filter} count={shown.length} />
          {shown.length === 0 ? (
            <p className={styles.empty}>Nothing shared in this category.</p>
          ) : (
            <ul className={styles.grid}>
              {shown.map((item) => (
                <li key={item.id}>
                  <CarerItemCard item={item} onOpen={open} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <CarerItemModal item={selected} onClose={close} firstName={data.firstName} />
    </>
  );
}
