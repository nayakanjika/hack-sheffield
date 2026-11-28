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
import { countByCategory, filterItems, getItems, NotLoggedInError, type Item } from "@/lib/items";

// TODO: send the scanned image or document to the scan pipeline (e.g. POST /api/scan).
function onScan(file: File) {
  console.log("[home] onScan", { name: file.name, type: file.type, size: file.size });
}

// TODO: send the recording to speech-to-text (e.g. POST /api/transcribe) and act on it.
function onVoice(blob: Blob) {
  console.log("[home] onVoice", { type: blob.type, size: blob.size });
}

/** Sidebar + header + grid. Reads ?category=… so it needs the Suspense boundary below. */
function LetterBrowser() {
  const router = useRouter();
  const filter = parseCategory(useSearchParams().get("category"));
  const [items, setItems] = useState<Item[] | null>(null);
  const [selected, setSelected] = useState<Item | null>(null);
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
  const loading = <p className={styles.muted}>Loading your letters…</p>;
  return (
    <HomeShell>
      <h1 className="visually-hidden">Home</h1>
      {session ? (
        <>
          <ActionButtons onScan={onScan} onVoice={onVoice} />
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
