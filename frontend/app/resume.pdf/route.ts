import "server-only";
import { connection } from "next/server";
import { getResumePdf } from "@/lib/public-career";
import { isDeferred } from "@/lib/public-fetch";
import { siteProfile } from "@/lib/site-profile";

/**
 * The approved résumé PDF. Crawlable on purpose: no X-Robots-Tag header, and robots.txt does not block it.
 * 404 when the PDF is not enabled for the site profile. Cached with the career data (tag `public:career`).
 */
export async function GET() {
  let result;
  try {
    // Phase R11: the primary profile unless SITE_PROFILE_SLUG overrides it.
    const site = await siteProfile();
    if (isDeferred(site)) {
      await connection();
      return new Response("Not available.", { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
    }
    if (!site.ok) return new Response("Not found.", { status: 404 });
    result = await getResumePdf(site.data);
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
      // Phase R11 part 3: named after the profile by the backend (checked to letters, digits and dashes).
      "Content-Disposition": `inline; filename="${result.data.filename}"`,
      "Cache-Control": "public, max-age=0, s-maxage=900, stale-while-revalidate=2592000",
    },
  });
}
