import "server-only";
import { cookies } from "next/headers";
import { after } from "next/server";
import { revalidatePublicAfterWrite } from "./public-revalidation";
import { indexNowTarget, submitIndexNow, urlsForWrite } from "./indexnow";

const configuredTimeout = Number(process.env.STUDIO_UPSTREAM_TIMEOUT_MS);
const studioTimeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout >= 1000
  ? Math.min(configuredTimeout, 120000)
  : 30000;

export async function studioProxy(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: Uint8Array, timeout = studioTimeoutMs) {
  const access = (await cookies()).get("admin_access")?.value;
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!access) return new Response(null, { status: 401 });
  if (!secret) return null;
  const base = new URL(path, process.env.BACKEND_URL ?? "http://localhost:8001");
  const headers = { "X-Internal-Auth": secret, Authorization: `Bearer ${access}`, ...(body ? { "Content-Type": "application/json" } : {}) };
  // IndexNow (only when configured for the production origin): a delete removes the item, so its URL is read first.
  const indexNow = method !== "GET" ? indexNowTarget() : null;
  let previous: unknown = null;
  if (indexNow && method === "DELETE") {
    try {
      const current = await fetch(base, { method: "GET", headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) });
      if (current.ok) previous = await current.json().catch(() => null);
    } catch { previous = null; }
  }
  try {
    const response = await fetch(base, {
      method,
      headers,
      ...(body ? { body: new Blob([new Uint8Array(body)]) } : {}),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeout),
    });
    if (method !== "GET" && response.ok) {
      revalidatePublicAfterWrite(path);
      if (indexNow) {
        // After the response: the owner does not wait for the engines. A failure is logged and never thrown.
        const copy = response.clone();
        try {
          after(async () => {
            const payload = method === "DELETE" ? previous : await copy.json().catch(() => null);
            await submitIndexNow(indexNow, urlsForWrite(path, payload, indexNow.origin));
          });
        } catch { /* no request scope (never on the Studio path) */ }
      }
    }
    return response;
  } catch { return null; }
}

export async function studioResponse(response: Response | null) {
  const headers: Record<string, string> = { "Cache-Control": "private, no-store" };
  const robots = response?.headers.get("X-Robots-Tag");
  const referrer = response?.headers.get("Referrer-Policy");
  if (robots) headers["X-Robots-Tag"] = robots;
  if (referrer) headers["Referrer-Policy"] = referrer;
  if (!response) return Response.json({ error: "Studio unavailable." }, { status: 503, headers });
  if (!response.ok) {
    const status = response.status === 403 || response.status === 401 ? 401 :
      [400, 404, 409, 422].includes(response.status) ? response.status : 503;
    let payload: unknown = null;
    try { payload = await response.clone().json(); } catch {}
    const fields = payload && typeof payload === "object" && "fields" in payload && payload.fields && typeof payload.fields === "object"
      ? Object.fromEntries(Object.entries(payload.fields as Record<string, unknown>).flatMap(([key, value]) => {
          if (!Array.isArray(value)) return [];
          const messages = value.filter((item): item is string => typeof item === "string").slice(0, 5);
          return messages.length ? [[key, messages] as const] : [];
        }))
      : undefined;
    // A delete refused because other content still uses the item keeps its explanation.
    const reason = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    const blocked = reason?.code === "delete_blocked" && typeof reason.message === "string" ? reason.message : null;
    const error = status === 409 ? blocked ?? "This content changed or the slug is unavailable." :
      status === 400 ? (typeof (payload as { error?: unknown })?.error === "string" ? (payload as { error: string }).error : "Please check the submitted fields.") :
      status === 404 ? "Content not found." :
        status === 401 ? "Sign in required." : "Studio unavailable.";
    const body: Record<string, unknown> = { error };
    if (fields && Object.keys(fields).length) body.fields = fields;
    return Response.json(body, { status, headers });
  }
  if (response.status === 204) return new Response(null, { status: 204, headers });
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") return Response.json({ error: "Studio unavailable." }, { status: 502, headers });
  return Response.json(data, { status: response.status, headers });
}
