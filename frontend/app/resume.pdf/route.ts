import "server-only";
import { connection } from "next/server";
import { getResumePdf } from "@/lib/public-career";
import { isDeferred } from "@/lib/public-fetch";

/**
 * The approved résumé PDF. Crawlable on purpose: no X-Robots-Tag header, and robots.txt does not block it.
 * 404 when the PDF is not enabled for the site profile. Cached with the career data (tag `public:career`).
 */
const SITE_SLUG = () => process.env.SITE_PROFILE_SLUG ?? "";

export async function GET() {
  const slug = SITE_SLUG();
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return new Response("Not found.", { status: 404 });
  let result;
  try {
    result = await getResumePdf(slug);
  } catch {
    await connection();
    return new Response("Not available.", { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  }
  if (isDeferred(result)) {
    await connection(); // build only: render at request time
    return new Response("Not available.", { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  }
  if (!result.ok) return new Response("Not found.", { status: 404, headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
  return new Response(result.data.bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="Adesina-Olagunju-Resume.pdf"',
      "Cache-Control": "public, max-age=0, s-maxage=900, stale-while-revalidate=2592000",
    },
  });
}
