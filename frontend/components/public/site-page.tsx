import { notFound } from "next/navigation";
import { getSitePage, type SitePageKind } from "@/lib/public-pages";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicUnavailable } from "@/components/public/public-states";

/** Now, Uses or Press kit (phase R6). 404 until the owner switches the page on in Studio ▸ Site ▸ Pages. */
export async function SitePageView({ kind }: { kind: SitePageKind }) {
  const result = await readPublicOrUnavailable(getSitePage(kind));
  if (!result.ok) {
    if ("unavailable" in result) return <PublicUnavailable />;
    notFound();
  }
  const page = result.data;
  const updated = new Date(page.updated_at);
  const label = Number.isNaN(updated.getTime()) ? "" : updated.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return <main id="main-content" tabIndex={-1} className="ds-container py-16 sm:py-24">
    <article className="site-page">
      <header className="site-page-header">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{page.title}</h1>
        {page.intro && <p className="editorial ds-muted mt-4 text-xl">{page.intro}</p>}
        {label && <p className="ds-muted mt-3 text-sm">Last updated <time dateTime={page.updated_at}>{label}</time></p>}
      </header>
      {/* Sanitised by the backend's Tiptap renderer (backend/core/rich_text.py), as for articles. */}
      <div className="article-prose site-page-body" dangerouslySetInnerHTML={{ __html: page.safe_html }} />
    </article>
  </main>;
}

export async function sitePageMetadataSource(kind: SitePageKind) {
  const result = await readPublicOrUnavailable(getSitePage(kind));
  return result.ok ? result.data : null;
}
