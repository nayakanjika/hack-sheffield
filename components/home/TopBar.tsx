"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import AccessibilityPanel from "./AccessibilityPanel";
import { AccessibilityIcon } from "./icons";
import { styles } from "./styles";

const NAV = [
  { href: "/profile", label: "User" },
  { href: "/backend", label: "Backend" },
] as const;

export default function TopBar() {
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

      <nav aria-label="Account">
        <div className={styles.nav}>
          {NAV.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={styles.navLink}
              aria-current={pathname === href ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
          {/* A plain <a>, not <Link>: Auth0's /auth/logout route must be a full page load. */}
          <a href="/auth/logout" className={styles.navLink} aria-label="Log out">
            Out
          </a>
        </div>
      </nav>
    </header>
  );
}
