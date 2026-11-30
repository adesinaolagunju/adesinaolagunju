import { canonical, siteOrigin } from "@/lib/seo";
import { getPublicSite, NAVIGATION } from "@/lib/public-site";
import { discovery, headers, xml } from "@/lib/discovery";

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  if (!["pages.xml", "articles.xml", "projects.xml", "gallery.xml"].includes(name))
    return new Response("Not found", { status: 404, headers });
  const data = await discovery();
  if (!data) return new Response("Discovery unavailable", { status: 503, headers });
  const site = await getPublicSite();
  const entries = name === "pages.xml" ? ["/", "/profile", "/knowledge",
    ...NAVIGATION.filter((item) => site?.navigation.includes(item.key)).map((item) => item.href)]
    .map((path) => ({ url: canonical(path), updated: "" })) :
    data.records.filter((item) => item.kind === ({ "articles.xml": "article", "projects.xml": "project",
      "gallery.xml": "gallery" } as Record<string, string>)[name]).filter((item) => {
      try { return new URL(item.url).origin === siteOrigin(); } catch { return false; }
    });
  const unique = new Map(entries.map((item) => [item.url, item]));
  const items = [...unique.values()].map((item) => `<url><loc>${xml(item.url)}</loc>${item.updated ? `<lastmod>${xml(item.updated)}</lastmod>` : ""}</url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</urlset>`,
    { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}
