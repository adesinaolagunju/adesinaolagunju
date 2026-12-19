import type { Availability } from "@/lib/site-chrome";

/** "Available for projects" with a status dot (Studio ▸ Site ▸ Header & footer). Shared by the shell and the pages. */
export function AvailabilityPill({ value, className = "" }: { value: Availability; className?: string }) {
  return <p className={`public-availability ${className}`} data-status={value.status}>
    <span className="public-availability-dot" aria-hidden="true" />{value.text}
  </p>;
}
