// Phase R9 part 2: merge duplicate organisations (Experience › Organisations).
import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

export async function POST(request: Request) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 8192) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("POST", "/api/v1/admin/career/organizations/merge", body));
}
