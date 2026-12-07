"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Records one aggregate page-view event per public path navigation. No cookies or identifiers.
 * The send waits until the browser is idle (so it never competes with the first paint) and uses sendBeacon where
 * the browser has it, falling back to a keepalive fetch.
 */
export function AnalyticsBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    const body = JSON.stringify({ event: "page_view", path: pathname });
    const send = () => {
      if (typeof navigator.sendBeacon === "function" &&
        navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }))) return;
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        cache: "no-store",
        keepalive: true,
      }).catch(() => {});
    };
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1));
    const handle = idle(send);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(handle as number);
      else window.clearTimeout(handle as number);
    };
  }, [pathname]);
  return null;
}
