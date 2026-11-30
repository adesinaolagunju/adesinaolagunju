"use client";

import { useEffect, useRef } from "react";

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  // The original error may contain backend URLs or upstream details; show a
  // fixed message and do not render error.message or error.digest in the UI.
  const main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.focus(); }, []);
  return (
    <main ref={main} id="studio-content" tabIndex={-1} className="ds-container py-20" role="alert">
      <h1 className="text-2xl font-semibold">Studio temporarily unavailable</h1>
      <p className="ds-muted mt-2">Your session is unchanged. Try again, or return to sign in if the problem continues.</p>
      <button className="ds-button ds-button-primary mt-6" onClick={retry}>Retry</button>
    </main>
  );
}
