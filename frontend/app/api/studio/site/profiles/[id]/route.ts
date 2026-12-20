import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

/** Phase R11 part 2: delete a profile that is not the primary one (JSON: expected_revision, confirm_slug). */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 4096) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("DELETE", `/api/v1/admin/site/profiles/${id}`, body, 60000));
}
