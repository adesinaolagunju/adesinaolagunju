"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { NavigationKey } from "@/lib/public-site";

type Item = { key: NavigationKey; label: string; href: string };

/** Desktop: the links in the header. Under 768px: a Menu button that opens a full-height sheet with the same links. */
export function Navigation({ items }: { items: Item[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  // Escape, Tab (focus stays inside the sheet) and outside clicks, only while the sheet is open.
  useEffect(() => {
    if (!open) return;
    sheet.current?.querySelector<HTMLElement>("a[href]")?.focus();
    function closeAndReturn() { setOpen(false); button.current?.focus(); }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); closeAndReturn(); return; }
      if (event.key !== "Tab" || !sheet.current) return;
      const focusable = Array.from(sheet.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (sheet.current && !sheet.current.contains(target) && !button.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  if (!items.length) return null;
  const current = (href: string) => (pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined);

  return <>
    <nav aria-label="Main navigation" className="public-desktop-nav">
      {items.map((item) => <Link key={item.key} href={item.href} aria-current={current(item.href)} className="public-nav-link">{item.label}</Link>)}
    </nav>
    <button ref={button} type="button" className="public-menu-button" aria-expanded={open} aria-controls="public-menu-sheet"
      onClick={() => setOpen((value) => !value)}>Menu</button>
    {open && <div ref={sheet} id="public-menu-sheet" role="dialog" aria-modal="true" aria-label="Site menu" className="public-menu-sheet">
      <nav aria-label="Mobile navigation" className="public-menu-links">
        {items.map((item) => <Link key={item.key} href={item.href} aria-current={current(item.href)} className="public-menu-link"
          onClick={() => setOpen(false)}>{item.label}</Link>)}
      </nav>
    </div>}
  </>;
}
