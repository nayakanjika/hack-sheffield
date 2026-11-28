"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import AccessibilityPanel from "./AccessibilityPanel";
import { AccessibilityIcon } from "./icons";
import { styles } from "./styles";
import { logOut } from "./useSession";

/** Nav per role: a carer gets "Carer" | "Out" (no Backend). */
const NAV = {
  user: [
    { href: "/profile", label: "User" },
    { href: "/backend", label: "Backend" },
  ],
  carer: [{ href: "/carer-view", label: "Carer" }],
} as const;

/** "guest" (login page): just the accessibility button, no nav. */
export default function TopBar({ mode = "user" }: { mode?: "user" | "carer" | "guest" }) {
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

      {mode !== "guest" && (
      <nav aria-label="Account">
        <div className={styles.nav}>
          {NAV[mode].map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={styles.navLink}
              aria-current={pathname === href ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
          <button type="button" className={styles.navLink} aria-label="Log out" onClick={() => void logOut()}>
            Out
          </button>
        </div>
      </nav>
      )}
    </header>
  );
}
