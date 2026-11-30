"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Records one aggregate page-view event per public path navigation. No cookies or identifiers. */
export function AnalyticsBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "page_view", path: pathname }),
      cache: "no-store",
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);
  return null;
}
