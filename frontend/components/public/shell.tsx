import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { FOOTER_EXTRA_KEYS, HEADER_KEYS, NAVIGATION, type NavigationKey, type PublicSite } from "@/lib/public-site";
import { Navigation, ThemeToggle } from "./navigation";
import { SearchDialog } from "./search-dialog";
import { AnalyticsBeacon } from "./analytics-beacon";

export function PublicShell({ site, children }: { site: PublicSite | null; children: ReactNode }) {
  const visible = (keys: NavigationKey[]) => keys.flatMap((key) => NAVIGATION.filter((item) => item.key === key && site?.navigation.includes(key)));
  const items = visible(HEADER_KEYS);
  const footerItems = visible([...HEADER_KEYS, ...FOOTER_EXTRA_KEYS]);
  return <>
    <AnalyticsBeacon />
    <a href="#main-content" className="skip-link">Skip to content</a>
    <header className="public-header"><div className="ds-container public-header-inner">
      <Link href="/" className="public-wordmark">{site?.display_name || "Home"}</Link>
      <div className="public-header-actions"><Suspense fallback={null}><Navigation items={items} /></Suspense><SearchDialog /><ThemeToggle /></div>
    </div></header>
    {children}
    <footer className="public-footer"><div className="ds-container public-footer-inner">
      <div><p className="public-footer-name">{site?.display_name || "Home"}</p><p className="ds-muted text-sm">A personal website.</p></div>
      <div className="public-footer-links"><nav aria-label="Footer navigation"><Link href="/">Home</Link>{footerItems.map((item) => <Link key={item.key} href={item.href}>{item.label}</Link>)}<Link href="/privacy">Privacy</Link><Link href="/feed.xml">RSS</Link></nav>
        {!!site?.social_links.length && <nav aria-label="Social links">{site.social_links.map((link) => <a key={`${link.label}-${link.url}`} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}<span className="sr-only"> (opens in a new tab)</span></a>)}</nav>}
      </div>
    </div></footer>
  </>;
}
