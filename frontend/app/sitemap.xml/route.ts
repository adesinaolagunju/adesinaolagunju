import { canonical } from "@/lib/seo";
import { discoveryFailure, headers, readDiscovery, xml } from "@/lib/discovery";

/** The index lists the child sitemaps only while the data behind them can be read, so it never advertises a 503. */
export async function GET() {
  const read = await readDiscovery();
  if (!read.ok) return discoveryFailure(read, "Discovery unavailable");
  const entries = ["pages", "articles", "projects", "gallery"].map((name) =>
    `<sitemap><loc>${xml(canonical(`/sitemaps/${name}.xml`))}</loc></sitemap>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</sitemapindex>`,
    { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}
