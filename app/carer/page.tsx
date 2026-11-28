// /carer: a support worker logs in (Auth0), then, with the person's permission,
// enters their two backup scrambles to read their letters with them.
import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { auth0, auth0Configured } from "@/lib/auth0";
import { CarerRestore } from "./CarerRestore";

export const metadata: Metadata = { title: "Carer access · Cubicle" };

export default function CarerPage() {
  return (
    <main className="mx-auto max-w-2xl p-4 sm:p-8">
      <h1 className="text-3xl font-bold">Carer access</h1>
      <p className="mt-2 text-lg">
        For support workers helping someone read their letters. Only use this with the person&apos;s permission.
      </p>
      <Suspense fallback={<p className="mt-6">Checking your login…</p>}>
        <CarerGate />
      </Suspense>
    </main>
  );
}

async function CarerGate() {
  await connection(); // always per-request: login state must never be prerendered
  if (!auth0Configured || !auth0) {
    return (
      <p role="status" className="mt-6 rounded border border-current p-4">
        Carer login isn&apos;t set up on this server yet.
      </p>
    );
  }

  const session = await auth0.getSession();
  if (!session) {
    return (
      <section className="mt-6" aria-labelledby="login-heading">
        <h2 id="login-heading" className="text-xl font-semibold">
          Please log in
        </h2>
        <p className="mt-2">You need a carer account to open someone&apos;s letters.</p>
        {/* Plain <a>, not <Link>: login must be a full navigation (see Auth0 SDK docs). */}
        <a
          href="/auth/login?returnTo=/carer"
          className="mt-4 inline-flex min-h-11 items-center rounded bg-black px-6 text-lg font-semibold text-white focus:outline-4 focus:outline-offset-2 dark:bg-white dark:text-black"
        >
          Log in
        </a>
      </section>
    );
  }

  const who = session.user.name ?? session.user.email ?? "carer";
  return (
    <>
      <p className="mt-6 flex flex-wrap items-center gap-4">
        <span>
          Logged in as <strong>{who}</strong>
        </span>
        <a href="/auth/logout" className="inline-flex min-h-11 items-center underline focus:outline-4">
          Log out
        </a>
      </p>
      <CarerRestore />
    </>
  );
}
