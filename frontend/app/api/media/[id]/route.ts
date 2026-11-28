import { validMutation } from "@/lib/admin-auth";
import { mediaProxy } from "@/lib/media-proxy";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403, headers });
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404, headers });
  const response = await mediaProxy("DELETE", `/api/v1/admin/media/${id}`);
  if (!response) return Response.json({ error: "Media library unavailable." }, { status: 503, headers });
  if (!response.ok) return Response.json({ error: response.status === 409 ? "This asset is in use." : "Unable to delete this asset." }, { status: response.status === 409 ? 409 : 503, headers });
  return new Response(null, { status: 204, headers });
}
