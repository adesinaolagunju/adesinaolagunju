"use client";

import { ChevronDown, Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { NavLink } from "@/lib/site-chrome";
import { Dialog, DialogClose, SheetContent } from "@/components/ui/dialog";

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
 * (the header button, availability and social icons). The sheet is the shared Radix sheet (R3): focus moves to the
 * first link and stays inside, Escape or Close menu closes it, focus returns to Menu, and the page behind is inert.
 */
export function Navigation({ items, more = [], sheetExtras }: { items: NavLink[]; more?: NavLink[]; sheetExtras?: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  const all = [...items, ...more];
  if (!all.length && !sheetExtras) return null;
  const current = (href: string) => (href.startsWith("/") && (pathname === href || pathname.startsWith(`${href}/`)) ? "page" : undefined);

  return <>
    {all.length > 0 && <nav aria-label="Main navigation" className="public-desktop-nav">
      {items.map((item) => <NavAnchor key={`${item.key}-${item.href}`} item={item} current={current(item.href)} className="public-nav-link" />)}
      {more.length > 0 && <MoreMenu items={more} current={current} />}
    </nav>}
    <Dialog open={open} onOpenChange={setOpen}>
      <button ref={button} type="button" className="public-menu-button" aria-expanded={open} aria-controls="public-menu-sheet"
        aria-haspopup="dialog" aria-label="Menu" onClick={() => setOpen((value) => !value)}>
        {open ? <X aria-hidden="true" size={22} /> : <MenuIcon aria-hidden="true" size={22} />}
      </button>
      <SheetContent id="public-menu-sheet" title="Site menu" side="full" overlay={false} className="public-menu-sheet"
        onOpenAutoFocus={(event) => {
          // The first link, not the Close button (which comes first in the sheet).
          const link = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("a[href]");
          if (link) { event.preventDefault(); link.focus(); }
        }}
        onCloseAutoFocus={(event) => { event.preventDefault(); button.current?.focus(); }}>
        <div className="public-menu-sheet-top">
          <DialogClose className="public-menu-close" aria-label="Close menu"><X aria-hidden="true" size={22} /></DialogClose>
        </div>
        <nav aria-label="Mobile navigation" className="public-menu-links">
          {all.map((item) => <NavAnchor key={`${item.key}-${item.href}`} item={item} current={current(item.href)} className="public-menu-link"
            onClick={() => setOpen(false)} />)}
        </nav>
        {sheetExtras && <div className="public-menu-extras" onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) setOpen(false);
        }}>{sheetExtras}</div>}
      </SheetContent>
    </Dialog>
  </>;
}
