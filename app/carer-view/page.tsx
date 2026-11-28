"use client";

import { Suspense } from "react";
import CarerDashboard from "@/components/home/CarerDashboard";
import HomeShell from "@/components/home/HomeShell";
import { styles } from "@/components/home/styles";
import { useSession } from "@/components/home/useSession";

/**
 * Carer view: read-only, carer-safe fields only. Carers only: no session goes to /login, a user goes
 * to /home. (Not /carer: that path belongs to the Auth0 carer page.) Every API call checks again.
 */
export default function CarerViewPage() {
  const session = useSession("carer");
  const loading = <p className={styles.muted}>Loading…</p>;
  return (
    <HomeShell mode="carer">
      {session ? <Suspense fallback={loading}>{<CarerDashboard />}</Suspense> : loading}
    </HomeShell>
  );
}
