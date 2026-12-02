import "server-only";
import { cookies } from "next/headers";
import { revalidatePublicAfterWrite } from "./public-revalidation";

const configuredTimeout = Number(process.env.STUDIO_UPSTREAM_TIMEOUT_MS);
const studioTimeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout >= 1000
  ? Math.min(configuredTimeout, 120000)
  : 30000;

export async function studioProxy(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: Uint8Array, timeout = studioTimeoutMs) {
  const access = (await cookies()).get("admin_access")?.value;
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!access) return new Response(null, { status: 401 });
  if (!secret) return null;
  try {
    const response = await fetch(new URL(path, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      method,
      headers: { "X-Internal-Auth": secret, Authorization: `Bearer ${access}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: new Blob([new Uint8Array(body)]) } : {}),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeout),
    });
    if (method !== "GET" && response.ok) revalidatePublicAfterWrite(path);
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
    const error = status === 409 ? "This content changed or the slug is unavailable." :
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
