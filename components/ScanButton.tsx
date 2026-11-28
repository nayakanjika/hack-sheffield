"use client";

import { useRef } from "react";

interface ScanButtonProps {
  busy: boolean;
  label?: string;
  onFile: (file: File) => void;
}

/** A big "Take photo" button backed by a hidden camera file input. */
export default function ScanButton({ busy, label = "Take photo", onFile }: ScanButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        className="big"
        disabled={busy}
        aria-busy={busy}
        onClick={() => inputRef.current?.click()}
      >
        <svg
          aria-hidden="true"
          focusable="false"
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
          <circle cx="12" cy="13.5" r="3.5" />
        </svg>
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="visually-hidden"
        aria-label="Photo of your letter"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset so picking the same file again still fires change.
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}
