// /carer: a support worker logs in (Auth0), then, with the person's permission,
// enters their two backup scrambles to read their letters with them (read-only, in memory).
import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import HomeShell from "@/components/home/HomeShell";
import { styles } from "@/components/home/styles";
import { auth0, auth0Configured } from "@/lib/auth0";
import CarerArea from "./CarerArea";

export const metadata: Metadata = { title: "Carer access · Cubicle" };

export default function CarerPage() {
  return (
    <Suspense
      fallback={
        <HomeShell mode="carer" section="Carer view">
          <p className={styles.muted}>Checking your login…</p>
        </HomeShell>
      }
    >
      <CarerGate />
    </Suspense>
  );
}

async function CarerGate() {
  await connection(); // always per-request: login state must never be prerendered

  if (!auth0Configured || !auth0) {
    return (
      <HomeShell mode="carer" section="Carer view">
        <section className={styles.loginPanel} aria-labelledby="carer-h">
          <h1 id="carer-h" className={styles.heading}>
            Carer access
          </h1>
          <p role="status" className={styles.alert}>
            <strong>Auth0 not configured.</strong> Carer login isn&apos;t set up on this server yet: the
            AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET and AUTH0_SECRET settings are missing.
          </p>
          <p>
            <a href="/carer/demo" className={styles.accentLink}>
              Try the demo carer login
            </a>
          </p>
        </section>
      </HomeShell>
    );
  }

  const session = await auth0.getSession();
  if (!session) {
    return (
      <HomeShell mode="carer" section="Carer view">
        <section className={styles.loginPanel} aria-labelledby="carer-h">
          <h1 id="carer-h" className={styles.heading}>
            Carer access
          </h1>
          <p>
            For family members and support workers helping someone read their letters. You need a carer account,
            and the person&apos;s permission.
          </p>
          {/* Plain <a>, not <Link>: login must be a full navigation (see Auth0 SDK docs). */}
          <a href="/auth/login?returnTo=/carer" className={styles.primaryLink}>
            Log in as a carer
          </a>
        </section>
      </HomeShell>
    );
  }

  const who = session.user.name ?? session.user.email ?? "carer";
  return (
    <HomeShell mode="carer" section="Carer view" carerLoggedIn>
      <CarerArea who={who} />
    </HomeShell>
  );
}
