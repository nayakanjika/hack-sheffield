"use client";

import { useEffect } from "react";
import { applySettings, getSettings } from "@/lib/settings";

/** Applies saved display settings to the html element once on load. */
export default function ApplySettings() {
  useEffect(() => applySettings(getSettings()), []);
  return null;
}
