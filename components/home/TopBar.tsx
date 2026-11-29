"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import AccessibilityPanel from "./AccessibilityPanel";
import { AccessibilityIcon } from "./icons";
import { styles } from "./styles";
import SyncIndicator from "./SyncIndicator";

interface Props {
  /** "user": the person whose letters live on this device (no account). "carer": Auth0 under /carer. */
  mode?: "user" | "carer";
  /** Carer mode only: whether there's an Auth0 session (shows "Out"). */
  carerLoggedIn?: boolean;
}

export default function TopBar({ mode = "user", carerLoggedIn = false }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headingId = useId();

  // Close on Esc (focus back to the button) or a click outside the panel.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <header className={styles.topBar}>
      <div className={styles.topLeft}>
        <div ref={wrapRef} className={styles.settingsWrap}>
          <button
            ref={buttonRef}
            type="button"
            className={styles.settingsButton}
            aria-label="Accessibility settings"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            onClick={() => setOpen((v) => !v)}
          >
            <AccessibilityIcon />
          </button>
          {open && <AccessibilityPanel id={panelId} headingId={headingId} />}
        </div>
        {/* The device's own box only: the carer side never touches it. */}
        {mode === "user" && <SyncIndicator />}
      </div>

      <nav aria-label={mode === "carer" ? "Carer" : "Main"}>
        <div className={styles.nav}>
          {mode === "user" ? (
            <>
              <Link href="/backup" className={styles.navLink} aria-current={pathname === "/backup" ? "page" : undefined}>
                Backup
              </Link>
              {/* Plain <a>: /carer runs through the Auth0 proxy, so it must be a full page load. */}
              <a href="/carer" className={styles.navLink}>
                Carer login
              </a>
            </>
          ) : (
            <>
              <a href="/carer" className={styles.navLink} aria-current={pathname.startsWith("/carer") ? "page" : undefined}>
                Carer
              </a>
              {carerLoggedIn && (
                // Plain <a> to Auth0's logout. The full page load also drops any letters held in memory.
                <a href="/auth/logout" className={styles.navLink} aria-label="Log out">
                  Out
                </a>
              )}
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
