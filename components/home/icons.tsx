// Inline icons for the home screen. All decorative: the button text or aria-label names the action.

const common = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

/** An asterisk inside a circle: the accessibility settings symbol. */
export function AccessibilityIcon() {
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6.5v11M7.2 9.25l9.6 5.5M7.2 14.75l9.6-5.5" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg {...common}>
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </svg>
  );
}

export function MicIcon() {
  return (
    <svg {...common}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg {...common} strokeWidth={2.5}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/** Warning triangle: always shown with words ("Needs attention soon" or "Expired"). */
export function WarningIcon({ className }: { className?: string }) {
  return (
    <svg {...common} strokeWidth={2.5} className={className}>
      <path d="M12 3.5 2.5 20h19L12 3.5z" />
      <path d="M12 10v4.5M12 17.25v.01" />
    </svg>
  );
}

/** Open eye: "Visible to carer". */
export function EyeIcon({ className }: { className?: string }) {
  return (
    <svg {...common} className={className}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/** Shield: carer view banner. */
export function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg {...common} className={className}>
      <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" />
    </svg>
  );
}
