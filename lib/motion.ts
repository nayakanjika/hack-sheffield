"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-reduce-motion"],
  });
  return () => {
    media.removeEventListener("change", onChange);
    observer.disconnect();
  };
}

function getSnapshot(): boolean {
  return (
    window.matchMedia(QUERY).matches ||
    document.documentElement.dataset.reduceMotion === "true"
  );
}

/** True when the OS asks for reduced motion or the app sets html[data-reduce-motion="true"]. */
export function useReduceMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
