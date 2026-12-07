import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { FOOTER_EXTRA_KEYS, HEADER_KEYS, NAVIGATION, type NavigationKey, type PublicSite } from "@/lib/public-site";
import { Navigation } from "./navigation";
import { SearchLauncher } from "./search-launcher";
import { AnalyticsBeacon } from "./analytics-beacon";
import { CopyrightYear } from "./copyright-year";

export function PublicShell({ site, children }: { site: PublicSite | null; children: ReactNode }) {
  const visible = (keys: NavigationKey[]) => keys.flatMap((key) => NAVIGATION.filter((item) => item.key === key && site?.navigation.includes(key)));
  const items = visible(HEADER_KEYS);
  const footerItems = visible([...HEADER_KEYS, ...FOOTER_EXTRA_KEYS]);
  const name = site?.display_name || "Home";
  return <>
    <AnalyticsBeacon />
    <a href="#main-content" className="skip-link">Skip to content</a>
    <header className="public-header"><div className="ds-container public-header-inner">
      <Link href="/" className="public-wordmark">{name}</Link>
      <div className="public-header-actions"><Suspense fallback={null}><Navigation items={items} /></Suspense><SearchLauncher /></div>
    </div></header>
    {children}
    <footer className="public-footer">
      <div className="ds-container public-footer-inner">
        <div className="public-footer-identity">
          <p className="public-footer-name">{name}</p>
          {site?.headline && <p className="public-footer-description">{site.headline}</p>}
        </div>
        <nav aria-label="Footer navigation" className="public-footer-col">
          <Link href="/">Home</Link>
          {footerItems.map((item) => <Link key={item.key} href={item.href}>{item.label}</Link>)}
          <Link href="/privacy">Privacy</Link>
          <a href="/feed.xml">RSS</a>
        </nav>
        <div className="public-footer-col">
          {!!site?.social_links.length && <nav aria-label="Social links" className="public-footer-col">
            {site.social_links.map((link) => <a key={`${link.label}-${link.url}`} href={link.url} target="_blank" rel="noopener noreferrer">
              {link.label}<span className="sr-only"> (opens in a new tab)</span></a>)}
          </nav>}
          {site?.contact.email && <p><a href={`mailto:${site.contact.email}`}>{site.contact.email}</a></p>}
        </div>
      </div>
      <p className="public-footer-copy ds-container">© <CopyrightYear /> {name}</p>
    </footer>
  </>;
}
