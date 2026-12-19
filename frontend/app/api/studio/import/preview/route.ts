import { validMutation } from "@/lib/admin-auth";
import { boundedBody, mediaProxy } from "@/lib/media-proxy";
import { studioResponse } from "@/lib/studio-proxy";

/** Phase R11: reads a JSON Resume file or a LinkedIn export (multipart: profile, file). The backend writes nothing. */
export async function POST(request: Request) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;")) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body) return Response.json({ error: "The file is larger than 8 MB." }, { status: 413 });
  return studioResponse(await mediaProxy("POST", "/api/v1/admin/import/preview", body, contentType));
}
