"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { styles } from "@/components/home/styles";

type Who = "me" | "carer";

/** The login card: "Me" (no account, this device) or "Carer" (Auth0), each with a demo login. */
export default function LoginPanel({ auth0Ready }: { auth0Ready: boolean }) {
  const id = useId();
  const [who, setWho] = useState<Who>("me");

  return (
    <div className={styles.loginWrap}>
      <section className={styles.loginPanel} aria-labelledby={`${id}-h`}>
        <div className={styles.loginHead}>
          <span className={styles.logoLarge} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <h1 id={`${id}-h`} className={styles.heading}>
            Log in to Cubicle
          </h1>
        </div>

        <fieldset className={styles.roleToggle}>
          <legend className="visually-hidden">Log in as</legend>
          {(
            [
              ["me", "Me"],
              ["carer", "A carer"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className={styles.segment}>
              <input type="radio" name={`${id}-who`} value={value} checked={who === value} onChange={() => setWho(value)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>

        {who === "me" ? (
          <div className={styles.loginBody}>
            <p>Your letters live on this device, locked and backed up. There&apos;s no password to remember.</p>
            <Link href="/home" className={styles.primaryLink}>
              Open my letters
            </Link>

            <div className={styles.demoBox}>
              <h2 className={styles.label}>Demo login</h2>
              <p className={styles.small}>
                Starts a fresh demo with 6 example letters (council tax, parking, hospital and more). It replaces the
                letters on this device.
              </p>
              {/* Plain <a>: ?demo is read once on page load to make the fresh box. */}
              <a href="/home?demo=6" className={styles.accentLink}>
                Demo login
              </a>
            </div>
          </div>
        ) : (
          <div className={styles.loginBody}>
            <p>
              For family members and support workers. You&apos;ll need the person&apos;s permission and their 2 backup
              scrambles, which open all of their letters.
            </p>
            {auth0Ready ? (
              // Plain <a>, not <Link>: Auth0 login must be a full page load.
              <a href="/auth/login?returnTo=/carer" className={styles.primaryLink}>
                Log in with Auth0
              </a>
            ) : (
              <p className={styles.alert} role="status">
                <strong>Auth0 not configured.</strong> Carer login isn&apos;t set up on this server yet. Use the demo
                below.
              </p>
            )}

            <div className={styles.demoBox}>
              <h2 className={styles.label}>Demo carer login</h2>
              <p className={styles.small}>
                Opens the carer view with the 6 example letters. No account, and nothing real is shown.
              </p>
              <Link href="/carer/demo" className={styles.accentLink}>
                Demo carer login
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
