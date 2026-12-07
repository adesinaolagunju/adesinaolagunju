import { canonical, clipDescription } from "@/lib/seo";
import { discoveryFailure, headers, readDiscovery, xml } from "@/lib/discovery";

/** An excerpt for a feed item: the article's excerpt (or the start of its text), at most 300 characters. */
const excerpt = (summary: string) => clipDescription(summary, 300);

export async function GET() {
  const read = await readDiscovery();
  if (!read.ok) return discoveryFailure(read, "Feed unavailable");
  const data = read.data;
  const items = data.records.filter((item) => item.kind === "article").slice(0, 100).map((item) =>
    `<item><guid isPermaLink="false">${xml(item.id)}</guid><title>${xml(item.title)}</title><link>${xml(item.url)}</link>` +
    (item.author ? `<dc:creator>${xml(item.author)}</dc:creator>` : "") +
    `<description>${xml(excerpt(item.summary))}</description><pubDate>${xml(new Date(item.published).toUTCString())}</pubDate></item>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom"><channel>` +
    `<title>${xml(data.profile.name)} — Insights</title><link>${xml(canonical("/insights"))}</link>` +
    `<description>${xml(data.profile.headline || data.profile.bio)}</description>` +
    `<atom:link href="${xml(canonical("/feed.xml"))}" rel="self" type="application/rss+xml"/>` +
    `<lastBuildDate>${xml(new Date(data.profile.updated).toUTCString())}</lastBuildDate>${items}</channel></rss>`,
    { headers: { ...headers, "Content-Type": "application/rss+xml; charset=utf-8" } });
}
