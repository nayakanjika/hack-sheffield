"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import ActionButtons from "@/components/home/ActionButtons";
import CardGrid from "@/components/home/CardGrid";
import CategoryHeader from "@/components/home/CategoryHeader";
import CategorySidebar from "@/components/home/CategorySidebar";
import HomeShell from "@/components/home/HomeShell";
import ItemCarerControls from "@/components/home/ItemCarerControls";
import ItemModal from "@/components/home/ItemModal";
import { styles } from "@/components/home/styles";
import { useSession } from "@/components/home/useSession";
import { parseCategory } from "@/lib/categories";
import { ask, transcribe } from "@/lib/api";
import { countByCategory, filterItems, getItems, lettersForAsk, NotLoggedInError, type Item } from "@/lib/items";
import { scanForApproval } from "@/lib/scanFlow";
import { getSettings } from "@/lib/settings";

/** What the Scan / Voice buttons are doing, shown as text (never just a spinner). */
type Status = { text: string; tone: "info" | "error" } | null;

/** Sidebar + header + grid. Reads ?category=… so it needs the Suspense boundary below. */
function LetterBrowser() {
  const router = useRouter();
  const params = useSearchParams();
  const filter = parseCategory(params.get("category"));
  const itemParam = params.get("item"); // set after approving a letter, or by voice search
  const [items, setItems] = useState<Item[] | null>(null);
  const [picked, setPicked] = useState<Item | null>(null);
  // Derived (no setState in an effect): the card the user opened, else the one named in ?item=.
  const selected = picked ?? (itemParam ? (items?.find((i) => i.id === itemParam) ?? null) : null);
  const setSelected = setPicked;
  const [loadError, setLoadError] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let live = true;
    getItems().then(
      (list) => live && setItems(list),
      (error: unknown) => {
        if (!live) return;
        if (error instanceof NotLoggedInError) return router.replace("/login");
        setItems([]);
        setLoadError(true);
      },
    );
    return () => {
      live = false;
    };
  }, [router]);

  /** After a save in the modal: update the grid and the open modal. */
  function saved(item: Item) {
    setItems((list) => list?.map((i) => (i.id === item.id ? item : i)) ?? list);
    setSelected(item);
  }

  function open(item: Item, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setSelected(item);
  }

  function close() {
    setSelected(null);
    if (itemParam) {
      const next = new URLSearchParams(params);
      next.delete("item");
      router.replace(next.size ? `/home?${next}` : "/home");
    }
    // Back to the card that opened it, once the modal has closed.
    requestAnimationFrame(() => openerRef.current?.focus());
  }

  const counts = items ? countByCategory(items) : {};
  const shownCount = items ? filterItems(items, filter).length : null;

  return (
    <div className={styles.browse}>
      <div className={styles.browseSide}>
        <CategorySidebar filter={filter} counts={counts} />
      </div>
      <section className={styles.browseMain} aria-label="Letters">
        <CategoryHeader filter={filter} count={shownCount} />
        {loadError && (
          <p role="alert" className={styles.alert}>
            <strong className={styles.error}>Error:</strong> Couldn&apos;t load your letters. Check your
            connection and refresh the page.
          </p>
        )}
        <CardGrid items={items} filter={filter} onOpen={open} />
      </section>
      <ItemModal
        item={selected}
        onClose={close}
        extraFields={selected && <ItemCarerControls key={selected.id} item={selected} onSaved={saved} />}
      />
    </div>
  );
}

/** Logged-in home: scan and talk buttons, then letters filtered by category. Cards open their details. */
export default function HomePage() {
  // Users only: no session goes to /login, a carer goes to /carer-view. The API checks again.
  const session = useSession("user");
  const router = useRouter();
  const [status, setStatus] = useState<Status>(null);
  const loading = <p className={styles.muted}>Loading your letters…</p>;

  /** Scan button: read the letter, then the approve screen (which comes back here with it open). */
  async function onScan(file: File) {
    setStatus({ text: "Reading your letter… this takes a few seconds.", tone: "info" });
    try {
      const outcome = await scanForApproval(file, "/home");
      if (outcome === "queued") {
        setStatus({ text: "No signal. We'll read this letter when you're back online.", tone: "info" });
      } else {
        router.push("/approve");
      }
    } catch (error) {
      console.error("[home] scan failed", error);
      setStatus({ text: "Sorry, we couldn't read that photo. Please try again in good light.", tone: "error" });
    }
  }

  /** Mic button: speech -> text -> find the matching letter -> open it. */
  async function onVoice(blob: Blob) {
    if (!navigator.onLine) {
      setStatus({ text: "Voice search needs a signal. Your letters are still here below.", tone: "info" });
      return;
    }
    setStatus({ text: "Listening to your question…", tone: "info" });
    try {
      const { text } = await transcribe(blob);
      if (!text.trim()) {
        setStatus({ text: "Sorry, we didn't catch that. Hold the button and try again.", tone: "error" });
        return;
      }
      setStatus({ text: `You asked: “${text}”. Looking through your letters…`, tone: "info" });
      const letters = await lettersForAsk();
      if (!letters.length) {
        setStatus({ text: "You don't have any letters saved yet.", tone: "info" });
        return;
      }
      const res = await ask({ question: text, letters, language: getSettings().language });
      setStatus({ text: res.answer, tone: "info" });
      if (res.letterId) router.replace(`/home?item=${encodeURIComponent(res.letterId)}`);
    } catch (error) {
      console.error("[home] voice search failed", error);
      setStatus({ text: "Sorry, voice search didn't work. Please try again.", tone: "error" });
    }
  }
  return (
    <HomeShell>
      <h1 className="visually-hidden">Home</h1>
      {session ? (
        <>
          <ActionButtons onScan={onScan} onVoice={onVoice} />
          <p
            role={status?.tone === "error" ? "alert" : "status"}
            aria-live="polite"
            className={status?.tone === "error" ? styles.alert : styles.muted}
          >
            {status?.text}
          </p>
          <Suspense fallback={loading}>
            <LetterBrowser />
          </Suspense>
        </>
      ) : (
        loading
      )}
    </HomeShell>
  );
}
