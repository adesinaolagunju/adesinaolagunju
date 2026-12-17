"use client";

import { ChevronDown, Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { NavLink } from "@/lib/site-chrome";

function NavAnchor({ item, className, current, onClick }: { item: NavLink; className: string; current?: "page"; onClick?: () => void }) {
  if (item.external) {
    return <a href={item.href} className={className} onClick={onClick}
      {...(item.new_tab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {item.label}{item.new_tab && <span className="sr-only"> (opens in a new tab)</span>}
    </a>;
  }
  return <Link href={item.href} aria-current={current} className={className} onClick={onClick}>{item.label}</Link>;
}

/** "More ▾": a disclosure with the overflow links. Closes on Escape, outside click or choosing a link. */
function MoreMenu({ items, current }: { items: NavLink[]; current: (href: string) => "page" | undefined }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } }
    function onPointer(event: MouseEvent) { if (root.current && !root.current.contains(event.target as Node)) setOpen(false); }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onPointer); };
  }, [open]);
  const active = items.some((item) => current(item.href));
  return <div ref={root} className="public-more">
    <button ref={button} type="button" className={active ? "public-nav-link public-more-button is-active" : "public-nav-link public-more-button"}
      aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)}>
      More<ChevronDown aria-hidden="true" size={16} />
    </button>
    {open && <ul id={panelId} className="public-more-panel">
      {items.map((item) => <li key={`${item.key}-${item.href}`}>
        <NavAnchor item={item} className="public-more-link" current={current(item.href)} onClick={() => setOpen(false)} />
      </li>)}
    </ul>}
  </div>;
}

/**
 * Desktop (≥ 1024px): the header links, then "More ▾" for the overflow links.
 * Smaller screens: a Menu button (icon) that opens a full-height sheet with every link and `sheetExtras`
 * (the header button, availability and social icons).
 */
export function Navigation({ items, more = [], sheetExtras }: { items: NavLink[]; more?: NavLink[]; sheetExtras?: ReactNode }) {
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

  const all = [...items, ...more];
  if (!all.length && !sheetExtras) return null;
  const current = (href: string) => (href.startsWith("/") && (pathname === href || pathname.startsWith(`${href}/`)) ? "page" : undefined);

  return <>
    {all.length > 0 && <nav aria-label="Main navigation" className="public-desktop-nav">
      {items.map((item) => <NavAnchor key={`${item.key}-${item.href}`} item={item} current={current(item.href)} className="public-nav-link" />)}
      {more.length > 0 && <MoreMenu items={more} current={current} />}
    </nav>}
    <button ref={button} type="button" className="public-menu-button" aria-expanded={open} aria-controls="public-menu-sheet"
      aria-label="Menu" onClick={() => setOpen((value) => !value)}>
      {open ? <X aria-hidden="true" size={22} /> : <MenuIcon aria-hidden="true" size={22} />}
    </button>
    {open && <div ref={sheet} id="public-menu-sheet" role="dialog" aria-modal="true" aria-label="Site menu" className="public-menu-sheet">
      <div className="public-menu-sheet-top">
        <button type="button" className="public-menu-close" aria-label="Close menu" onClick={() => { setOpen(false); button.current?.focus(); }}>
          <X aria-hidden="true" size={22} />
        </button>
      </div>
      <nav aria-label="Mobile navigation" className="public-menu-links">
        {all.map((item) => <NavAnchor key={`${item.key}-${item.href}`} item={item} current={current(item.href)} className="public-menu-link"
          onClick={() => setOpen(false)} />)}
      </nav>
      {sheetExtras && <div className="public-menu-extras" onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) setOpen(false);
      }}>{sheetExtras}</div>}
    </div>}
  </>;
}
