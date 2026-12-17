"use client";

import { Clock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import type { ChromeButton } from "@/lib/site-chrome";

// One shared minute ticker for every clock on the page.
const tickListeners = new Set<() => void>();
let tickTimer: number | undefined;
function subscribeMinute(listener: () => void) {
  tickListeners.add(listener);
  if (tickTimer === undefined) tickTimer = window.setInterval(() => tickListeners.forEach((item) => item()), 30_000);
  return () => {
    tickListeners.delete(listener);
    if (!tickListeners.size && tickTimer !== undefined) { window.clearInterval(tickTimer); tickTimer = undefined; }
  };
}

function formatTime(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone, timeZoneName: "short" }).format(new Date());
  } catch { return ""; }
}

/** "14:32 WAT": the owner's local time, rendered in the browser (a cached page must not freeze the clock). */
export function LocalTime({ timeZone }: { timeZone: string }) {
  const value = useSyncExternalStore(subscribeMinute, () => formatTime(timeZone), () => "");
  if (!value) return null;
  return <p className="public-local-time"><Clock aria-hidden="true" size={16} /><span>Local time <time>{value}</time></span></p>;
}

/** The call-to-action band above the footer. Hidden on the contact page, where it would point at itself. */
export function FooterCallToAction({ cta, children }: { cta: ChromeButton & { title: string }; children?: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/contact" || (cta.href.startsWith("/") && pathname === cta.href)) return null;
  return <section className="public-cta-band" aria-label="Get in touch">
    <div className="ds-container public-cta-band-inner">
      <p className="public-cta-band-title">{cta.title}</p>
      <div className="public-cta-band-actions">
        {cta.external
          ? <a className="public-cta-button is-on-primary" href={cta.href}>{cta.label}</a>
          : <Link className="public-cta-button is-on-primary" href={cta.href}>{cta.label}</Link>}
        {children}
      </div>
    </div>
  </section>;
}
