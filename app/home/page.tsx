"use client";

import { useEffect, useRef, useState } from "react";
import ActionButtons from "@/components/home/ActionButtons";
import CardGrid from "@/components/home/CardGrid";
import HomeShell from "@/components/home/HomeShell";
import ItemModal from "@/components/home/ItemModal";
import { styles } from "@/components/home/styles";
import { getItems, type Item } from "@/lib/items";

// TODO: send the scanned image or document to the scan pipeline (e.g. POST /api/scan).
function onScan(file: File) {
  console.log("[home] onScan", { name: file.name, type: file.type, size: file.size });
}

// TODO: send the recording to speech-to-text (e.g. POST /api/transcribe) and act on it.
function onVoice(blob: Blob) {
  console.log("[home] onVoice", { type: blob.type, size: blob.size });
}

/** Logged-in home: scan and talk buttons, then a grid of letters. Clicking a card opens its details. */
export default function HomePage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [selected, setSelected] = useState<Item | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let live = true;
    getItems().then(
      (list) => live && setItems(list),
      () => live && setItems([]),
    );
    return () => {
      live = false;
    };
  }, []);

  function open(item: Item, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setSelected(item);
  }

  function close() {
    setSelected(null);
    // Back to the card that opened it, once the modal has closed.
    requestAnimationFrame(() => openerRef.current?.focus());
  }

  return (
    <HomeShell>
      <h1 className="visually-hidden">Home</h1>
      <ActionButtons onScan={onScan} onVoice={onVoice} />
      <section aria-labelledby="letters-heading">
        <h2 id="letters-heading" className={styles.heading}>
          Your letters
        </h2>
        <CardGrid items={items} onOpen={open} />
      </section>
      <ItemModal item={selected} onClose={close} />
    </HomeShell>
  );
}
