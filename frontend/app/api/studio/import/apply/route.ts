import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

/** Phase R11: creates the chosen import items as drafts (JSON: profile, items; at most 500 items). */
export async function POST(request: Request) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 4 * 1024 * 1024) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("POST", "/api/v1/admin/import/apply", body, 60000));
}
