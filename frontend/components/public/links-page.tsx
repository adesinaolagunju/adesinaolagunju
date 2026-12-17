import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { safeMediaUrl } from "@/lib/career";
import { getLinksPage, type LinkButton } from "@/lib/public-features";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { getPublicSite } from "@/lib/public-site";
import { PublicUnavailable } from "@/components/public/public-states";
import { SocialIconRow, channelsFor } from "@/components/public/social-icons";

function Button({ item }: { item: LinkButton }) {
  const className = `links-button${item.highlight ? " is-highlight" : ""}`;
  const body = <><span className="grid gap-0.5"><span className="links-button-title">{item.title}</span>
    {item.description && <span className="links-button-description">{item.description}</span>}</span>
    {!item.url.startsWith("/") && <ArrowUpRight aria-hidden="true" size={18} className="flex-none" />}</>;
  if (item.url.startsWith("/")) return <Link href={item.url} className={className}>{body}</Link>;
  const external = /^https?:/i.test(item.url);
  return <a href={item.url} className={className} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{body}
    {external && <span className="sr-only"> (opens in a new tab)</span>}</a>;
}

/** Phase R10: /links, one column of big buttons for an Instagram or TikTok bio. 404 until switched on in Studio ▸ Site ▸ Features. */
export async function LinksPageView() {
  const result = await readPublicOrUnavailable(getLinksPage());
  if (!result.ok) {
    if ("unavailable" in result) return <PublicUnavailable />;
    notFound();
  }
  const page = result.data;
  let site = null;
  try { site = optionalPublic(await readPublicOrUnavailable(getPublicSite())); } catch { site = null; }
  const portrait = page.portrait && safeMediaUrl(page.portrait.url) ? page.portrait : null;
  const initials = page.name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return <main id="main-content" tabIndex={-1} className="ds-container py-12 sm:py-16">
    <div className="links-page">
      <header className="links-header">
        {portrait
          ? <Image src={safeMediaUrl(portrait.url)!} alt={portrait.alt} width={Math.min(portrait.width, 240)} height={Math.min(portrait.height, 240)}
            sizes="112px" className="links-portrait" priority />
          : <span className="links-portrait is-initials" aria-hidden="true">{initials}</span>}
        <h1 className="text-3xl font-semibold tracking-tight">{page.name}</h1>
        {page.headline && <p className="ds-muted">{page.headline}</p>}
      </header>
      {page.links.length > 0
        ? <ul className="links-list" aria-label="Links">{page.links.map((item) => <li key={`${item.title}-${item.url}`}><Button item={item} /></li>)}</ul>
        : <p className="ds-muted text-center">No links yet.</p>}
      {site && <SocialIconRow channels={channelsFor("footer", site.social_links, site.contact)} label="Find me on" className="links-social" />}
    </div>
  </main>;
}

export async function linksPageMetadataSource() {
  try {
    const result = await readPublicOrUnavailable(getLinksPage());
    return result.ok ? result.data : null;
  } catch { return null; }
}
