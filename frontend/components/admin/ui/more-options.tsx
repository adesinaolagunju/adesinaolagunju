import type { ReactNode } from "react";

/** Rarely used fields (slug, SEO, canonical, featured, private note) stay out of the way until opened. */
export function MoreOptions({ children, label = "More options" }: { children: ReactNode; label?: string }) {
  return <details className="rounded-lg border border-[color:var(--border)] p-4">
    <summary className="cursor-pointer font-medium">{label}</summary>
    <div className="mt-4 grid gap-5">{children}</div>
  </details>;
}
