"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";

// The dialog code is fetched on the first click only; the button below is rendered by the server.
const SearchDialog = dynamic(() => import("./search-dialog"), { ssr: false, loading: () => null });

export function SearchLauncher() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={button} type="button" className="public-search-trigger" aria-haspopup="dialog" onClick={() => setOpen(true)}>Search</button>
    {open && <SearchDialog onClosed={() => { setOpen(false); button.current?.focus(); }} />}
  </>;
}
