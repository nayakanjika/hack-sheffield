"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { CubeColour } from "@/lib/categories";
import { CloseIcon } from "./icons";
import { styles } from "./styles";

interface Props {
  open: boolean;
  onClose: () => void;
  /** id of the element that names the dialog (its title). */
  labelledBy: string;
  colour: CubeColour;
  emergency?: boolean;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shared modal for the user's and the carer's item details: native <dialog> (dims and inerts the
 * page), closes on X, backdrop click or Esc, and keeps Tab inside while open.
 */
export default function ModalShell({ open, onClose, labelledBy, colour, emergency = false, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function trapFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`${styles.modal} ${emergency ? styles.modalEmergency : ""}`}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault(); // Esc: let React state close it, so it stays in sync
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose(); // the backdrop, not the content
      }}
      onKeyDown={trapFocus}
    >
      {open && (
        <>
          <div className={`${styles.modalStrip} ${styles.pattern} ${styles[colour]}`} aria-hidden="true" />
          <div className={styles.modalBody}>
            <button type="button" className={styles.closeButton} aria-label="Close" onClick={onClose} autoFocus>
              <CloseIcon />
            </button>
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}
