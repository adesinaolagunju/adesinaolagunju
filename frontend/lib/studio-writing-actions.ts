import "server-only";
import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

/** Allowlisted BFF proxy for authenticated article workflow actions. */
export async function writingAction(
  request: Request,
  params: Promise<{ id: string }>,
  action: "preview" | "draft" | "publish" | "autosave" | "revisions" | "restore",
  method: "GET" | "POST" = "POST",
) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  let body: Uint8Array | null = null;
  if (method === "POST") {
    if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
      return Response.json({ error: "Invalid request." }, { status: 400 });
    }
    body = await boundedBody(request);
    if (!body || body.byteLength > 65536) return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  return studioResponse(await studioProxy(method, `/api/v1/admin/writing/articles/${id}/${action}`, body ?? undefined));
}
