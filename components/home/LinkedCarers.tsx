"use client";

import { useEffect, useState } from "react";
import type { LinkedCarer } from "@/lib/carer/types";
import { styles } from "./styles";

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

/** The user's carers: invite a new one with a 6-digit code, see who's linked and when they last looked, revoke. */
export default function LinkedCarers() {
  const [carers, setCarers] = useState<LinkedCarer[] | null>(null);
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: "", error: false });

  const [reloads, setReloads] = useState(0); // bump to fetch the list again

  useEffect(() => {
    let live = true;
    fetch("/api/me/carers", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ carers: LinkedCarer[] }>;
      })
      .then((body) => live && setCarers(body.carers))
      .catch(() => live && setStatus({ text: "Couldn't load your carers.", error: true }));
    return () => {
      live = false;
    };
  }, [reloads]);

  async function createInvite() {
    const res = await fetch("/api/me/invite", { method: "POST" });
    if (!res.ok) return setStatus({ text: "Couldn't make a code. Try again.", error: true });
    setInvite((await res.json()) as { code: string; expiresAt: string });
    setStatus({ text: "New code ready. It works once, for 15 minutes.", error: false });
  }

  async function revoke(carer: LinkedCarer) {
    const res = await fetch(`/api/me/carers/${encodeURIComponent(carer.id)}`, { method: "DELETE" });
    setConfirming(null);
    if (!res.ok) return setStatus({ text: `Couldn't remove ${carer.firstName}. Try again.`, error: true });
    setStatus({ text: `${carer.firstName} can no longer see anything.`, error: false });
    setReloads((n) => n + 1);
  }

  return (
    <section className={styles.placeholder} aria-labelledby="carers-heading">
      <h2 id="carers-heading" className={styles.subheading}>
        Your carers
      </h2>
      <p className={styles.muted}>
        A carer sees what&apos;s due and what&apos;s urgent on the letters you share, never the letters themselves.
      </p>

      {carers === null ? (
        <p className={styles.muted}>Loading…</p>
      ) : carers.length === 0 ? (
        <p>No carers linked.</p>
      ) : (
        <ul className={styles.carerList}>
          {carers.map((carer) => (
            <li key={carer.id} className={styles.carerRow}>
              <div>
                <p className={styles.carerName}>{carer.firstName}</p>
                <p className={`${styles.muted} ${styles.small}`}>
                  Linked {when(carer.linkedAt)} ·{" "}
                  {carer.lastViewedAt ? `Last viewed by carer ${when(carer.lastViewedAt)}` : "Not viewed yet"}
                </p>
              </div>
              {confirming === carer.id ? (
                <div className={styles.confirmRow}>
                  <button type="button" className={styles.primaryButton} onClick={() => void revoke(carer)}>
                    Yes, remove {carer.firstName}
                  </button>
                  <button type="button" className={styles.secondaryButton} onClick={() => setConfirming(null)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" className={styles.secondaryButton} onClick={() => setConfirming(carer.id)}>
                  Remove access
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className={styles.inviteBox}>
        <h3 className={styles.label}>Invite a carer</h3>
        {invite ? (
          <p>
            Give them this code: <strong className={styles.inviteCode}>{invite.code.replace(/(\d{3})(\d{3})/, "$1 $2")}</strong>
            <span className={`${styles.muted} ${styles.small}`}> (works once, until {when(invite.expiresAt)})</span>
          </p>
        ) : (
          <p className={styles.muted}>They enter the code once, after logging in as a carer.</p>
        )}
        <button type="button" className={styles.primaryButton} onClick={() => void createInvite()}>
          {invite ? "Make a new code" : "Create invite code"}
        </button>
      </div>

      <p role="status" aria-live="polite" className={status.error ? styles.error : styles.muted}>
        {status.error && "Error: "}
        {status.text}
      </p>
    </section>
  );
}
