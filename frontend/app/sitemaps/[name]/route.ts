import { canonical, siteOrigin } from "@/lib/seo";
import { getPublicSite, NAVIGATION } from "@/lib/public-site";
import { getPublicCareer } from "@/lib/public-career";
import { discoveryFailure, headers, readDiscovery, xml, type RecordItem } from "@/lib/discovery";
import { connection } from "next/server";
import { isDeferred } from "@/lib/public-fetch";

const NAMES = ["pages.xml", "articles.xml", "projects.xml", "gallery.xml"] as const;

// Topics belong with the articles they group; albums with the photos they hold.
const RECORD_KINDS: Record<string, RecordItem["kind"][]> = {
  "articles.xml": ["article", "topic"], "projects.xml": ["project"], "gallery.xml": ["gallery", "album"],
};

/** Each sitemap is prebuilt when the backend answers at build time; otherwise it is rendered on request (503 when nothing is cached). */
export function generateStaticParams() {
  return NAMES.map((name) => ({ name }));
}

type Entry = { url: string; updated: string; image: string | null };

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  if (!(NAMES as readonly string[]).includes(name)) return new Response("Not found", { status: 404, headers });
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
  const origin = siteOrigin();
  // pages.xml is exactly the indexable pages: home, the navigation the owner shows, the résumé when enabled and /links
  // when switched on (phase R10).
  // Its lastmod is the latest change to the site (settings, profile or any record), from the backend.
  const pageUpdated = read.data.profile.updated;
  const entries: Entry[] = name === "pages.xml"
    ? ["/", ...NAVIGATION.filter((item) => navigation.includes(item.key)).map((item) => item.href),
      ...(resumeEnabled ? ["/resume.pdf"] : []), ...(site.ok && site.data.features.links_page ? ["/links"] : [])]
      .map((path) => ({ url: canonical(path), updated: pageUpdated, image: null }))
    : read.data.records
      .filter((item) => RECORD_KINDS[name].includes(item.kind))
      .filter((item) => {
        try { return new URL(item.url).origin === origin; } catch { return false; }
      })
      .map((item) => ({ url: item.url, updated: item.updated, image: item.image ? safeImage(item.image) : null }));
  const unique = new Map(entries.map((item) => [item.url, item]));
  const items = [...unique.values()].map((item) =>
    `<url><loc>${xml(item.url)}</loc><lastmod>${xml(item.updated)}</lastmod>` +
    (item.image ? `<image:image><image:loc>${xml(item.image)}</image:loc></image:image>` : "") + "</url>").join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${items}</urlset>`,
    { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}

/** An image URL the sitemap may list: https only, and only the public media host. */
function safeImage(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com" ? parsed.toString() : null;
  } catch {
    return null;
  }
}
