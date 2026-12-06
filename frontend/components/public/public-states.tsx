import Link from "next/link";

/** Shown when the backend cannot answer. Visible in the server response (not a boundary fallback). */
export function PublicUnavailable() {
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-20" role="status">
    <h1 className="text-3xl font-semibold">This page is temporarily unavailable.</h1>
    <p className="ds-muted mt-4">Please try again in a moment.</p>
    <p className="mt-6"><Link className="ds-link" href="/">Return home</Link></p>
  </main>;
}

/** Shown for an item that does not exist or is not published. Links to Home and the parent section. */
export function PublicNotFound({ parentHref, parentLabel }: { parentHref: string; parentLabel: string }) {
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-20">
    <h1 className="text-3xl font-semibold">This page could not be found.</h1>
    <p className="ds-muted mt-4">It may have moved, or it is not published.</p>
    <p className="mt-6 flex flex-wrap gap-4"><Link className="ds-link" href="/">Home</Link><Link className="ds-link" href={parentHref}>{parentLabel}</Link></p>
  </main>;
}
