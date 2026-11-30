import { canonical } from "@/lib/seo";
import { discovery, headers, xml } from "@/lib/discovery";

export async function GET() {
  const data = await discovery();
  if (!data) return new Response("Feed unavailable", { status: 503, headers });
  const items = data.records.filter((item) => item.kind === "article").slice(0, 100).map((item) =>
    `<item><guid isPermaLink="false">${xml(item.id)}</guid><title>${xml(item.title)}</title><link>${xml(item.url)}</link><description>${xml(item.summary)}</description><pubDate>${xml(new Date(item.published).toUTCString())}</pubDate></item>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${xml(data.profile.name)}</title><link>${xml(canonical("/"))}</link><description>${xml(data.profile.headline || data.profile.name)}</description>${items}</channel></rss>`,
    { headers: { ...headers, "Content-Type": "application/rss+xml; charset=utf-8" } });
}
