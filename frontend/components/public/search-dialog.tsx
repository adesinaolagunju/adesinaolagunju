"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Result = { group: string; title: string; url: string };

/**
 * The search dialog. It is loaded on the first click of the Search button (SearchLauncher), mounted open, and
 * unmounted when it closes, so public pages carry none of this code until someone searches.
 */
export default function SearchDialog({ onClosed }: { onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const value = query.trim();
    if (!value) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("Searching…");
      try {
        const response = await fetch(`/api/search?${new URLSearchParams({ q: value })}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as { results: Result[] };
        setResults(data.results);
        setStatus(data.results.length ? "Suggestions available." : "No suggestions found.");
      } catch {
        if (!controller.signal.aborted) { setResults([]); setStatus("Suggestions unavailable."); }
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  // Mounted once per open: show the modal and focus the field.
  useEffect(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  function close() {
    dialog.current?.close();
  }

  return <>
    <dialog ref={dialog} className="search-dialog" aria-labelledby="search-dialog-title"
      onClose={onClosed} onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); close(); }
      }}>
      <div className="search-dialog-header"><h2 id="search-dialog-title">Search the site</h2>
        <button type="button" className="ds-button ds-button-secondary" onClick={close} aria-label="Close search">Close</button></div>
      <form action="/search" method="get">
        <label className="ds-label" htmlFor="global-search-query">Search terms</label>
        <input ref={input} id="global-search-query" className="ds-input" type="search" name="q"
          value={query} maxLength={150} autoComplete="off" onChange={(event) => {
            setQuery(event.target.value); setResults([]); setStatus("");
          }} />
        <button className="ds-button ds-button-primary" type="submit">Search</button>
      </form>
      <p role="status" aria-live="polite">{status}</p>
      {results.length > 0 && <ul className="search-suggestions">{results.map((result) =>
        <li key={`${result.group}-${result.url}-${result.title}`}><Link href={result.url} onClick={close}>
          {result.title} <span className="ds-muted">({result.group})</span></Link></li>)}</ul>}
    </dialog>
  </>;
}
