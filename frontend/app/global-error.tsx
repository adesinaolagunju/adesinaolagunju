"use client";

/**
 * The only error UI. There is deliberately no `error.tsx` boundary: a React error boundary turns a
 * render failure during SSR into a 200 response, which would tell crawlers a broken page is fine.
 * Without one, a failure before the response streams becomes a real 500. Owns its document, since
 * it replaces the root layout.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main id="main-content" tabIndex={-1} role="alert" className="ds-container py-20">
          <h1 className="text-3xl font-semibold">This page is temporarily unavailable.</h1>
          <p className="ds-muted mt-4">Please try again in a moment.</p>
          <button type="button" onClick={reset} className="ds-button ds-button-primary mt-6">Try again</button>
        </main>
      </body>
    </html>
  );
}
