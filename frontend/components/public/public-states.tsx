import Link from "next/link";

/** Shown when the backend cannot answer. Visible in the server response (not a boundary fallback). */
export function PublicUnavailable() {
  return <main id="main-content" tabIndex={-1} className="state-block" role="status">
    <h1>This page is temporarily unavailable.</h1>
    <p>Please try again in a moment.</p>
    <p><Link className="home-text-link" href="/">Return home</Link></p>
  </main>;
}

/** Shown for an item that does not exist or is not published. Links to Home and the parent section. */
export function PublicNotFound({ parentHref, parentLabel }: { parentHref: string; parentLabel: string }) {
  return <main id="main-content" tabIndex={-1} className="state-block">
    <h1>This page could not be found.</h1>
    <p>It may have moved, or it is not published.</p>
    <p className="state-links"><Link className="home-text-link" href="/">Home</Link><Link className="home-text-link" href={parentHref}>Browse {parentLabel}</Link></p>
  </main>;
}
