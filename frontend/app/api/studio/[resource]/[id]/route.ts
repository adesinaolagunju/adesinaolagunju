import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { detailPath } from "@/lib/studio-allowlist";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

async function path(params: Promise<{ resource: string; id: string }>) {
  const { resource, id } = await params;
  return detailPath(resource, id);
}

export async function GET(request: Request, { params }: { params: Promise<{ resource: string; id: string }> }) {
  const values = await params;
  let target = await path(Promise.resolve(values));
  if (target && values.resource === "newsletter-campaigns" && new URL(request.url).searchParams.get("view") === "preview") target += "/action";
  if (target && values.resource === "profiles" && new URL(request.url).searchParams.get("view") === "settings") target += "/settings";
  if (target && values.resource === "profiles" && new URL(request.url).searchParams.get("view") === "readiness") target += "/readiness";
  if (target && values.resource === "profiles" && new URL(request.url).searchParams.get("view") === "preview") target += "?view=preview";
  return target ? studioResponse(await studioProxy("GET", target)) : Response.json({ error: "Not found." }, { status: 404 });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ resource: string; id: string }> }) {
  const target = await path(params);
  if (!target) return Response.json({ error: "Not found." }, { status: 404 });
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 65536) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("PATCH", target, body));
}

export async function DELETE(request: Request, { params }: { params: Promise<{ resource: string; id: string }> }) {
  const target = await path(params);
  if (!target) return Response.json({ error: "Not found." }, { status: 404 });
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 65536) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("DELETE", target, body));
}

export async function POST(request: Request, { params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource, id } = await params;
  const operation = new URL(request.url).searchParams.get("operation");
  const target = resource === "identity" && id === "reorder" ? "/api/v1/admin/identity/reorder" :
    resource === "newsletter-campaigns" && /^[1-9]\d{0,9}$/.test(id)
      ? `/api/v1/admin/newsletter/campaigns/${id}/action` :
    resource === "newsletter-subscribers" && /^[1-9]\d{0,9}$/.test(id)
      ? `/api/v1/admin/newsletter/subscribers/${id}` :
    resource === "newsletter-deliveries" && /^[1-9]\d{0,9}$/.test(id)
      ? `/api/v1/admin/newsletter/deliveries/${id}/retry` :
    resource === "contact-messages" && /^[1-9]\d{0,9}$/.test(id) && operation === "retry"
      ? `/api/v1/admin/contact/messages/${id}/retry` :
    resource === "profiles" && /^[1-9]\d{0,9}$/.test(id) && (operation === "settings" || operation === "publish-together" || operation === null)
      ? `/api/v1/admin/profiles/${id}/${operation === "settings" ? "settings" : operation === "publish-together" ? "publish-together" : "portrait"}` : null;
  if (!target) return Response.json({ error: "Not found." }, { status: 404 });
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 65536) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("POST", target, body, resource === "contact-messages" ? 15000 : undefined));
}
