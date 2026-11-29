"use client";

// Home for the person whose letters live on this device. No account: the letters are encrypted
// cubes in this browser (lib/letters), backed up to Solana. Everything here talks to lib/letters.

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import ActionButtons from "@/components/home/ActionButtons";
import CardGrid from "@/components/home/CardGrid";
import CategoryHeader from "@/components/home/CategoryHeader";
import CategorySidebar from "@/components/home/CategorySidebar";
import HomeShell from "@/components/home/HomeShell";
import ItemModal from "@/components/home/ItemModal";
import { styles } from "@/components/home/styles";
import { ask, scanLetter, transcribe } from "@/lib/api";
import { parseCategory } from "@/lib/categories";
import { prepareUpload } from "@/lib/image";
import { countByCategory, filterItems, toItem, type Item } from "@/lib/items";
import { applyChange, folderForDrawer, loadLetters, onEntries } from "@/lib/letters";
import { savePending } from "@/lib/pending";
import { addToQueue } from "@/lib/queue";
import { DRAWER_KEYS } from "@/lib/modes";
import { getSettings } from "@/lib/settings";
import { scheduleSync } from "@/lib/syncScheduler";
import type { DrawerKey } from "@/lib/types";

type Status = { text: string; error: boolean };
type ModalChange = Parameters<ComponentProps<typeof ItemModal>["onChange"]>[1];

/**
 * The letters on this device, each with the drawer folder it's in now (a move changes the folder,
 * not record.drawer).
 */
async function readItems(): Promise<Item[]> {
  const [letters, folders] = await Promise.all([
    loadLetters(),
    Promise.all(DRAWER_KEYS.map(async (key) => [await folderForDrawer(key), key] as const)),
  ]);
  const drawerOf = new Map<number, DrawerKey>(folders);
  return letters.map(({ record, node }) => toItem(record, node, drawerOf.get(node.parentId)));
}

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const filter = parseCategory(params.get("category"));
  const openId = params.get("open"); // set by /approve after filing, to show the new letter
  const [items, setItems] = useState<Item[] | null>(null);
  const [selected, setSelected] = useState<Item | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [status, setStatus] = useState<Status>({ text: "", error: false });
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const reload = useCallback(async () => {
    const list = await readItems();
    setItems(list);
    setSelected((current) => (current ? (list.find((i) => i.nodeId === current.nodeId) ?? null) : null));
  }, []);

  // Load the box, and reload (debounced) whenever its log changes.
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    readItems()
      .then((list) => live && setItems(list))
      .catch(() => {
        if (!live) return;
        setItems([]);
        setLoadError(true);
      });
    const stop = onEntries(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (live) reload().catch(() => undefined);
      }, 300);
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
      stop();
    };
  }, [reload]);

  // Just filed from /approve (?open=<id>): show that letter until the modal is closed.
  const justFiled = openId && items ? (items.find((i) => i.id === openId) ?? null) : null;
  const shownItem = selected ?? justFiled;

  function open(item: Item, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setSelected(item);
  }

  function close() {
    setSelected(null);
    if (openId) router.replace(filter === "all" ? "/home" : `/home?category=${filter}`, { scroll: false });
    requestAnimationFrame(() => openerRef.current?.focus());
  }

  /** Card actions all go through applyChange(nodeId, change), then a debounced sync. */
  async function change(item: Item, c: ModalChange) {
    if (c.type === "moveTo") {
      await applyChange(item.nodeId, { type: "move", parentId: await folderForDrawer(c.drawer) });
    } else {
      await applyChange(item.nodeId, c);
    }
    await reload();
    scheduleSync();
  }

  /** Scan → AI extraction → editable preview (/approve) → fileLetter there. Offline: queue the photo. */
  async function onScan(file: File) {
    const { language, readingLevel } = getSettings();
    try {
      setStatus({ text: "Getting your letter ready…", error: false });
      const image = await prepareUpload(file);
      if (!navigator.onLine) {
        await addToQueue(image, language, readingLevel);
        setStatus({ text: "You're offline. We'll read this letter when you're back online.", error: false });
        return;
      }
      setStatus({ text: "Reading your letter. This can take a minute…", error: false });
      const { runId, proposal } = await scanLetter(image, language, readingLevel);
      savePending({ runId, proposal });
      router.push("/approve");
    } catch (error) {
      const tooBig = error instanceof Error && error.message.startsWith("That PDF is too big");
      setStatus({
        text: tooBig ? error.message : "Couldn't read that letter. Try again with a clear photo or a PDF.",
        error: true,
      });
    }
  }

  /** Hold to Talk: transcribe the question, find the letter it's about, open it. */
  async function onVoice(blob: Blob) {
    const list = items ?? [];
    try {
      setStatus({ text: "Listening back…", error: false });
      const { text } = await transcribe(blob);
      setStatus({ text: `You asked: “${text}”. Looking…`, error: false });
      const { letterId, answer } = await ask({
        question: text,
        language: getSettings().language,
        letters: list.map((i) => ({
          id: i.id,
          sender: i.title,
          letterType: i.record.letterType,
          summary: i.description,
          deadline: i.deadline,
        })),
      });
      setStatus({ text: answer, error: false });
      const match = list.find((i) => i.id === letterId);
      if (match) setSelected(match);
    } catch {
      setStatus({ text: "Couldn't understand that. Try again, holding the button while you talk.", error: true });
    }
  }

  const counts = items ? countByCategory(items) : {};
  const shownCount = items ? filterItems(items, filter).length : null;

  return (
    <>
      <ActionButtons onScan={(file) => void onScan(file)} onVoice={(blob) => void onVoice(blob)} />
      {status.text && (
        <p role="status" aria-live="polite" className={status.error ? styles.error : styles.muted}>
          {status.error && "Error: "}
          {status.text}
        </p>
      )}
      <div className={styles.browse}>
        <div className={styles.browseSide}>
          <CategorySidebar filter={filter} counts={counts} />
        </div>
        <section className={styles.browseMain} aria-label="Letters">
          <CategoryHeader filter={filter} count={shownCount} />
          {loadError && (
            <p role="alert" className={styles.alert}>
              <strong className={styles.error}>Error:</strong> Couldn&apos;t open your letters on this device. Refresh
              the page; if it keeps happening, restore from your backup.
            </p>
          )}
          <CardGrid items={items} filter={filter} onOpen={open} />
        </section>
      </div>
      <ItemModal item={shownItem} onClose={close} onChange={change} />
    </>
  );
}

export default function HomePage() {
  return (
    <HomeShell section="Letters">
      <h1 className="visually-hidden">Your letters</h1>
      <Suspense fallback={<p className={styles.muted}>Loading your letters…</p>}>
        <Home />
      </Suspense>
    </HomeShell>
  );
}
