import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { profileOverride } from "@/lib/site-profile";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

/**
 * Phase R11 part 2: Settings › Site. GET adds what only the hosting knows: the SITE_PROFILE_SLUG override (a profile
 * slug, not a secret) and the site address. PATCH saves where new contact messages are emailed.
 */
export async function GET() {
  const response = await studioProxy("GET", "/api/v1/admin/site");
  if (!response || !response.ok) return studioResponse(response);
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") return Response.json({ error: "Studio unavailable." }, { status: 502 });
  let siteUrl: string | null = null;
  try { siteUrl = process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL).origin : null; } catch { siteUrl = null; }
  return Response.json({ ...data, override: profileOverride(), site_url: siteUrl }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 4096) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("PATCH", "/api/v1/admin/site/delivery", body));
}
