"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type KeyboardEvent } from "react";
import type { NavigationKey } from "@/lib/public-site";

type Item = { key: NavigationKey; label: string; href: string };

export function Navigation({ items }: { items: Item[] }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  function handleKey(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key === "Escape" && menu.current?.open) {
      event.preventDefault();
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    }
  }
  const links = (mobile = false) => items.map((item) => <Link
    key={item.key} href={item.href}
    aria-current={pathname === item.href || pathname.startsWith(`${item.href}/`) ? "page" : undefined}
    onClick={mobile ? () => { if (menu.current) menu.current.open = false; } : undefined}
    className="public-nav-link"
  >{item.label}</Link>);
  if (!items.length) return null;
  return <>
    <nav aria-label="Main navigation" className="public-desktop-nav">{links()}</nav>
    <details ref={menu} className="public-mobile-nav" onKeyDown={handleKey} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary aria-label={open ? "Menu, close navigation" : "Menu, open navigation"}>Menu <span aria-hidden="true">{open ? "−" : "+"}</span></summary>
      <nav aria-label="Mobile navigation" className="public-mobile-panel">{links(true)}</nav>
    </details>
  </>;
}
