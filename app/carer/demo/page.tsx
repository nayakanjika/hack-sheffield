"use client";

// /carer/demo: the carer view on the built-in example letters (lib/fixtures). No Auth0, no scrambles
// and no real data: it's for showing what a carer sees. Under /carer, so the Auth0 proxy covers it.

import { useRouter } from "next/navigation";
import { Suspense } from "react";
import CarerDashboard from "@/components/home/CarerDashboard";
import HomeShell from "@/components/home/HomeShell";
import { styles } from "@/components/home/styles";
import { fixtureLetters } from "@/lib/fixtures";
import { toItem } from "@/lib/items";

const DEMO_ITEMS = fixtureLetters.map((record, i) =>
  toItem(record, { id: i + 1, status: { read: i % 2 === 0, archived: false, todosDone: record.todos.map(() => false) } }),
);

export default function CarerDemoPage() {
  const router = useRouter();
  return (
    <HomeShell mode="carerDemo" section="Carer view (demo)">
      <p className={styles.demoNote} role="note">
        Demo: these are example letters, not a real person&apos;s.
      </p>
      <Suspense fallback={<p className={styles.muted}>Loading…</p>}>
        <CarerDashboard items={DEMO_ITEMS} onClose={() => router.push("/login")} />
      </Suspense>
    </HomeShell>
  );
}
