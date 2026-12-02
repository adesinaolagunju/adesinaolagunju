import { validMutation } from "@/lib/admin-auth";
import { mediaProxy } from "@/lib/media-proxy";

const headers = { "Cache-Control": "private, no-store" };

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403, headers });
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404, headers });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  const text = await request.text();
  if (text.length > 8192) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  const response = await mediaProxy("PATCH", `/api/v1/admin/media/${id}`, new TextEncoder().encode(text), "application/json");
  if (!response) return Response.json({ error: "Media library unavailable." }, { status: 503, headers });
  if (!response.ok) {
    if (response.status === 409) return Response.json({ error: "This asset changed elsewhere. Reload and retry." }, { status: 409, headers });
    if (response.status === 400) return Response.json({ error: "Invalid image metadata." }, { status: 400, headers });
    return Response.json({ error: "Unable to update asset." }, { status: 503, headers });
  }
  const data = await response.json().catch(() => null);
  return Response.json(data, { headers });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403, headers });
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404, headers });
  const response = await mediaProxy("DELETE", `/api/v1/admin/media/${id}`);
  if (!response) return Response.json({ error: "Media library unavailable." }, { status: 503, headers });
  if (!response.ok) return Response.json({ error: response.status === 409 ? "This asset is in use." : "Unable to delete this asset." }, { status: response.status === 409 ? 409 : 503, headers });
  return new Response(null, { status: 204, headers });
}
