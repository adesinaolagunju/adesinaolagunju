import { canonical, siteOrigin } from "@/lib/seo";
import { getPublicSite, NAVIGATION } from "@/lib/public-site";
import { getPublicCareer } from "@/lib/public-career";
import { discoveryFailure, headers, readDiscovery, xml } from "@/lib/discovery";
import { connection } from "next/server";
import { isDeferred } from "@/lib/public-fetch";

// Topics belong with the articles they group; albums with the photos they hold.
const RECORD_KINDS: Record<string, string[]> = { "articles.xml": ["article", "topic"], "projects.xml": ["project"], "gallery.xml": ["gallery", "album"] };

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  if (!["pages.xml", "articles.xml", "projects.xml", "gallery.xml"].includes(name))
    return new Response("Not found", { status: 404, headers });
  const read = await readDiscovery();
  if (!read.ok) return discoveryFailure(read, "Discovery unavailable");
  let site;
  try {
    site = await getPublicSite();
  } catch {
    await connection(); // during `next build` this defers the route instead of failing the build
    return discoveryFailure({ ok: false, status: 503 }, "Discovery unavailable");
  }
  if (isDeferred(site)) {
    await connection(); // build only: the route is rendered at request time
    return discoveryFailure({ ok: false, status: 503 }, "Discovery unavailable");
  }
  const navigation = site.ok ? site.data.navigation : [];
  // The résumé PDF is listed only when the backend says it is enabled (a failed read leaves it out).
  let resumeEnabled = false;
  try {
    const career = await getPublicCareer();
    resumeEnabled = career.ok && career.data.navigation.includes("resume");
  } catch { /* not listed */ }
  const entries = name === "pages.xml" ? ["/", ...NAVIGATION.filter((item) => navigation.includes(item.key)).map((item) => item.href),
    ...(resumeEnabled ? ["/resume.pdf"] : [])]
    .map((path) => ({ url: canonical(path), updated: "" })) :
    read.data.records.filter((item) => RECORD_KINDS[name].includes(item.kind)).filter((item) => {
      try { return new URL(item.url).origin === siteOrigin(); } catch { return false; }
    });
  const unique = new Map(entries.map((item) => [item.url, item]));
  const items = [...unique.values()].map((item) => `<url><loc>${xml(item.url)}</loc>${item.updated ? `<lastmod>${xml(item.updated)}</lastmod>` : ""}</url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</urlset>`,
    { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}
