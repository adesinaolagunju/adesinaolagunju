import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NAVIGATION, type PublicSite } from "@/lib/public-site";
import { Navigation, ThemeToggle } from "./navigation";
import { NewsletterSubscribePanel } from "./newsletter-panel";
import { SearchDialog } from "./search-dialog";
import { AnalyticsBeacon } from "./analytics-beacon";

export function PublicShell({ site, children }: { site: PublicSite | null; children: ReactNode }) {
  const items = NAVIGATION.filter((item) => site?.navigation.includes(item.key));
  return <>
    <AnalyticsBeacon />
    <a href="#main-content" className="skip-link">Skip to content</a>
    <header className="public-header"><div className="ds-container public-header-inner">
      <Link href="/" className="public-wordmark">{site?.display_name || "Home"}</Link>
      <div className="public-header-actions"><Suspense fallback={null}><Navigation items={items} /></Suspense><SearchDialog /><ThemeToggle /></div>
    </div></header>
    {children}
    <footer className="public-footer"><div className="ds-container public-footer-inner">
      <div><p className="public-footer-name">{site?.display_name || "Home"}</p><p className="ds-muted text-sm">A personal website.</p>
        <NewsletterSubscribePanel id="newsletter-footer" compact heading="Notes worth revisiting"
          description="Essays and updates on technology, history and leadership." /></div>
      <div className="public-footer-links"><nav aria-label="Footer navigation"><Link href="/">Home</Link>{items.map((item) => <Link key={item.key} href={item.href}>{item.label}</Link>)}<Link href="/privacy">Privacy</Link><a href="/sitemap.xml">Sitemap</a></nav>
        {!!site?.social_links.length && <nav aria-label="Social links">{site.social_links.map((link) => <a key={`${link.label}-${link.url}`} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}<span className="sr-only"> (opens in a new tab)</span></a>)}</nav>}
      </div>
    </div></footer>
  </>;
}
