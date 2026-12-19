"use client";

import dynamic from "next/dynamic";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SearchPage } from "./search-dialog";

// The dialog code is fetched on the first click only; the button below is rendered by the server.
const SearchDialog = dynamic(() => import("./search-dialog"), { ssr: false, loading: () => null });

/** `pages` are the menu's own pages, offered as "Go to" shortcuts in the palette. */
export function SearchLauncher({ pages = [] }: { pages?: SearchPage[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // Ctrl+K / ⌘K opens search from anywhere on the page (phase R4).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen(true); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return <>
    <button ref={button} type="button" className="public-search-trigger" aria-haspopup="dialog" title="Search (Ctrl+K)"
      onClick={() => setOpen(true)}><Search aria-hidden="true" size={18} /><span className="sr-only">Search</span>
      <span className="public-search-label" aria-hidden="true">Search</span><kbd className="public-search-kbd" aria-hidden="true">⌘K</kbd></button>
    {open && <SearchDialog pages={pages} onClosed={() => { setOpen(false); button.current?.focus(); }} />}
  </>;
}
