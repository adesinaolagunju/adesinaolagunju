"use client";

import { useEffect, useRef } from "react";

export default function ErrorBoundary({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.focus(); }, []);
  return (
    <main ref={main} id="main-content" tabIndex={-1} role="alert" className="ds-container py-20">
      <h1 className="text-3xl font-semibold">Something went wrong.</h1>
      <p className="ds-muted mt-4">Please try again.</p>
      <button type="button" onClick={retry} className="ds-button ds-button-primary mt-6">Try again</button>
    </main>
  );
}
