"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * The current year. Static pages cannot read the clock at build time, so the prerendered HTML has no year;
 * the browser fills it in on load (the year is absent without JavaScript).
 */
export function CopyrightYear() {
  const year = useSyncExternalStore(subscribe, () => String(new Date().getFullYear()), () => "");
  return <span suppressHydrationWarning>{year}</span>;
}
