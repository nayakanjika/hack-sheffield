"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import AccessibilityPanel from "./AccessibilityPanel";
import { AccessibilityIcon } from "./icons";
import { styles } from "./styles";
import SyncIndicator from "./SyncIndicator";

export type TopBarMode = "user" | "carer" | "carerDemo" | "guest";

interface Props {
  /**
   * "user": the person whose letters live on this device. "carer": Auth0 under /carer.
   * "carerDemo": the demo carer (no Auth0, example letters). "guest": the login page.
   */
  mode?: TopBarMode;
  /** Shown after "Cubicle", like the warehouse's "Warehouse". */
  section?: string;
  /** Carer mode only: whether there's an Auth0 session (shows "Log out"). */
  carerLoggedIn?: boolean;
}

interface NavItem {
  href: string;
  label: string;
  /** Plain <a> (full page load): needed for Auth0 routes and /carer. */
  plain?: boolean;
  current?: (path: string) => boolean;
}

function navFor(mode: TopBarMode, carerLoggedIn: boolean): NavItem[] {
  switch (mode) {
    case "user":
      return [
        { href: "/home", label: "Letters", current: (p) => p === "/home" },
        { href: "/backup", label: "Backup", current: (p) => p === "/backup" },
        { href: "/warehouse", label: "Warehouse", current: (p) => p === "/warehouse" },
        // No account: "Log out" just leaves for the login page. The letters stay on this device.
        { href: "/login", label: "Log out" },
      ];
    case "carer":
      return [
        { href: "/carer", label: "Carer", plain: true, current: (p) => p === "/carer" },
        // Auth0's logout. The full page load also drops any letters held in memory.
        ...(carerLoggedIn ? [{ href: "/auth/logout", label: "Log out", plain: true }] : []),
      ];
    case "carerDemo":
      return [
        { href: "/carer/demo", label: "Carer (demo)", current: (p) => p === "/carer/demo" },
        { href: "/login", label: "Log out", plain: true },
      ];
    default:
      return [];
  }
}

/** The dark bar along the top, matching the warehouse header. */
export default function TopBar({ mode = "user", section, carerLoggedIn = false }: Props) {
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

  const nav = navFor(mode, carerLoggedIn);

  return (
    <header className={styles.topBar}>
      <div className={styles.brand}>
        <span className={styles.logo} aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </span>
        <span className={styles.brandName}>Cubicle</span>
        {section && <span className={styles.brandSection}>{section}</span>}
      </div>

      {nav.length > 0 && (
        <nav aria-label={mode === "user" ? "Main" : "Carer"} className={styles.barNavWrap}>
          <div className={styles.nav}>
            {nav.map((item) => {
              const current = item.current?.(pathname) ? "page" : undefined;
              return item.plain ? (
                <a key={item.href} href={item.href} className={styles.navLink} aria-current={current}>
                  {item.label}
                </a>
              ) : (
                <Link key={item.href} href={item.href} className={styles.navLink} aria-current={current}>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <div className={styles.barRight}>
        {/* The device's own box only: the carer side never touches it. */}
        {mode === "user" && <SyncIndicator />}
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
      </div>
    </header>
  );
}
