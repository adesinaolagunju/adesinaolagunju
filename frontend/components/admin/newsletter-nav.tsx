"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { label: "Overview", href: "/admin/newsletter" },
  { label: "Subscribers", href: "/admin/newsletter/subscribers" },
  { label: "Campaigns", href: "/admin/newsletter/campaigns" },
  { label: "Campaign editor", href: "/admin/newsletter/campaigns/new" },
  { label: "Delivery reports", href: "/admin/newsletter/delivery-reports" },
  { label: "Suppression", href: "/admin/newsletter/suppression" },
  { label: "Settings", href: "/admin/newsletter/settings" },
];

export function NewsletterNav() {
  const pathname = usePathname();
  return <nav className="newsletter-nav" aria-label="Newsletter sections">
    {SECTIONS.map((section) => {
      const active = section.href === "/admin/newsletter/campaigns/new"
        ? pathname.startsWith("/admin/newsletter/campaigns/")
        : pathname === section.href;
      return <Link key={section.href} href={section.href} aria-current={active ? "page" : undefined}
        className={active ? "is-active" : undefined}>{section.label}</Link>;
    })}
  </nav>;
}
