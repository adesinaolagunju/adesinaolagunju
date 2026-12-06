"use client";

import { useEffect, useRef } from "react";

/**
 * Studio error boundary. Scoped to the admin area only: public routes have no error boundary, so a
 * failed public render still produces a real 500 (see global-error.tsx). Admin pages are noindex
 * through the admin layout.
 */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.focus(); }, []);
  return (
    <main ref={main} id="main-content" tabIndex={-1} role="alert" className="ds-container py-20">
      <h1 className="text-3xl font-semibold">Something went wrong in the studio.</h1>
      <p className="ds-muted mt-4">Try again, or reload the page.</p>
      <button type="button" onClick={reset} className="ds-button ds-button-primary mt-6">Try again</button>
    </main>
  );
}
