import { validMutation } from "@/lib/admin-auth";
import { mediaProxy } from "@/lib/media-proxy";

const headers = { "Cache-Control": "private, no-store" };

/** Admin-only: switch an asset between public and private delivery (Cloudinary is moved first). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403, headers });
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404, headers });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  const text = await request.text();
  if (text.length > 1024) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  const response = await mediaProxy("POST", `/api/v1/admin/media/${id}/visibility`, new TextEncoder().encode(text), "application/json");
  if (!response) return Response.json({ error: "Media library unavailable." }, { status: 503, headers });
  if (!response.ok) {
    if (response.status === 409) return Response.json({ error: "This image changed elsewhere. Reload and retry." }, { status: 409, headers });
    if (response.status === 400) return Response.json({ error: "Invalid visibility request." }, { status: 400, headers });
    return Response.json({ error: "Unable to change visibility. The image was not changed." }, { status: 503, headers });
  }
  const data = await response.json().catch(() => null);
  return Response.json(data, { headers });
}
