"use client";

import Link from "next/link";

export default function PublicError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-20"><h1 className="text-3xl font-semibold">This page is unavailable.</h1><p className="ds-muted mt-4">Check your connection and try again.</p><div className="mt-6 flex flex-wrap gap-4"><button type="button" className="ds-button ds-button-primary" onClick={retry}>Try again</button><Link href="/" className="ds-button ds-button-secondary">Return home</Link></div></main>;
}
