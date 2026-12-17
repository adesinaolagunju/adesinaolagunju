import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import type { PublicSite } from "@/lib/public-site";
import type { Availability, ChromeButton } from "@/lib/site-chrome";
import { Navigation } from "./navigation";
import { SearchLauncher } from "./search-launcher";
import { AnalyticsBeacon } from "./analytics-beacon";
import { CopyrightYear } from "./copyright-year";
import { ThemeToggle } from "./theme-toggle";
import { SocialIconRow, channelsFor } from "./social-icons";
import { FooterCallToAction, LocalTime } from "./chrome-parts";
import { makeCopy } from "@/lib/site-copy";

function initialsOf(name: string): string {
  return name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

function AvailabilityPill({ value, className = "" }: { value: Availability; className?: string }) {
  return <p className={`public-availability ${className}`} data-status={value.status}>
    <span className="public-availability-dot" aria-hidden="true" />{value.text}
  </p>;
}

function CtaButton({ cta, className }: { cta: ChromeButton; className: string }) {
  return cta.external
    ? <a className={className} href={cta.href}>{cta.label}</a>
    : <Link className={className} href={cta.href}>{cta.label}</Link>;
}

/**
 * The public frame (phase R4): header with monogram, menu (Studio ▸ Site ▸ Header & footer), search, light/dark switch
 * and the optional header button; footer with the optional call-to-action band, social icons, availability, local time,
 * the menu and resources, and "Back to top".
 */
export function PublicShell({ site, darkMode = false, children }: { site: PublicSite | null; darkMode?: boolean; children: ReactNode }) {
  const name = site?.display_name || "Home";
  const chrome = site?.chrome;
  const footerChannels = site ? channelsFor("footer", site.social_links, site.contact) : [];
  const footerLinks = chrome?.footer_links ?? [];
  const copy = makeCopy(site?.copy);
  const sheetExtras = chrome && (chrome.cta || chrome.availability || footerChannels.length)
    ? <>
      {chrome.cta && <CtaButton cta={chrome.cta} className="public-cta-button is-block" />}
      {chrome.availability && <AvailabilityPill value={chrome.availability} />}
      <SocialIconRow channels={footerChannels} label="Contact and social links" />
    </> : undefined;
  return <>
    <AnalyticsBeacon />
    <a href="#main-content" className="skip-link">Skip to content</a>
    <header className="public-header" id="top"><div className="ds-container public-header-inner">
      <Link href="/" className="public-wordmark">
        <span className="public-monogram" aria-hidden="true">{initialsOf(name)}</span>
        <span>{name}</span>
      </Link>
      <div className="public-header-actions">
        <Suspense fallback={null}><Navigation items={chrome?.header ?? []} more={chrome?.more ?? []} sheetExtras={sheetExtras} /></Suspense>
        {chrome?.availability && <AvailabilityPill value={chrome.availability} className="is-header" />}
        <SearchLauncher />
        {darkMode && <ThemeToggle />}
        {chrome?.cta && <CtaButton cta={chrome.cta} className="public-cta-button is-header" />}
      </div>
    </div></header>
    {children}
    {chrome?.footer.cta && <FooterCallToAction cta={chrome.footer.cta} />}
    <footer className="public-footer">
      <div className="ds-container public-footer-inner">
        <div className="public-footer-identity">
          <p className="public-footer-name"><span className="public-monogram is-on-primary" aria-hidden="true">{initialsOf(name)}</span>{name}</p>
          {chrome?.footer.tagline && <p className="public-footer-description">{chrome.footer.tagline}</p>}
          {chrome?.availability && <AvailabilityPill value={chrome.availability} className="is-on-primary" />}
          {chrome?.footer.time_zone && <LocalTime timeZone={chrome.footer.time_zone} />}
          {footerChannels.length > 0 && <SocialIconRow channels={footerChannels} label="Contact and social links" className="is-on-primary" />}
        </div>
        <nav aria-label="Footer navigation" className="public-footer-nav">
          <div className="public-footer-group">
            <p className="public-footer-heading">{copy("footer.explore")}</p>
            <ul className="public-footer-links">
              <li><Link href="/">Home</Link></li>
              {footerLinks.map((item) => <li key={`${item.key}-${item.href}`}>
                {item.external
                  ? <a href={item.href} {...(item.new_tab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{item.label}
                    {item.new_tab && <span className="sr-only"> (opens in a new tab)</span>}</a>
                  : <Link href={item.href}>{item.label}</Link>}
              </li>)}
            </ul>
          </div>
          <div className="public-footer-group">
            <p className="public-footer-heading">{copy("footer.resources")}</p>
            <ul className="public-footer-links is-single">
              {site?.show_resume && <li><a href="/resume.pdf">Résumé (PDF)</a></li>}
              <li><a href="/feed.xml">RSS</a></li>
              <li><Link href="/privacy">Privacy</Link></li>
            </ul>
          </div>
        </nav>
      </div>
      <div className="ds-container public-footer-bottom">
        <p className="public-footer-copy">© <CopyrightYear /> {name}{chrome?.footer.note && <> · {chrome.footer.note}</>}</p>
        {(chrome?.footer.back_to_top ?? true) && <a className="public-back-to-top" href="#top">
          <ArrowUp aria-hidden="true" size={16} />{copy("footer.back_to_top")}</a>}
      </div>
    </footer>
  </>;
}
