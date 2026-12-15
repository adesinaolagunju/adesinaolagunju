import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { authRequest, cookieOptions, validMutation, type Action } from "@/lib/admin-auth";

const noStore = { "Cache-Control": "no-store, private" };
const accessMaxAge = 60 * 60; // 60 minutes; matches the backend access token and is refreshed automatically.
const refreshMaxAge = 60 * 60 * 24 * 2; // 2 days; matches the backend admin session lifetime.
const failure = (status: number, message: string) => Response.json({ error: message }, { status, headers: noStore });

async function readLoginBody(request: Request): Promise<unknown> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const jar = await cookies();
  if (action === "csrf") {
    const token = randomBytes(32).toString("hex");
    jar.set("admin_csrf", token, { ...cookieOptions, maxAge: 3600 });
    return Response.json({ token }, { headers: noStore });
  }
  if (action !== "me") return failure(404, "Not found.");
  const access = jar.get("admin_access")?.value;
  if (!access) return failure(401, "Sign in required.");
  const response = await authRequest("me", undefined, access);
  if (!response) return failure(503, "Service unavailable.");
  if (!response.ok) return response.status === 401 || response.status === 403
    ? failure(401, "Sign in required.")
    : failure(503, "Service unavailable.");
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object" || !("username" in data) || typeof data.username !== "string") {
    return failure(502, "Service unavailable.");
  }
  return Response.json({ username: data.username }, { headers: noStore });
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (!["login", "refresh", "logout", "revoke-all"].includes(action)) return failure(404, "Not found.");
  if (!await validMutation(request)) return failure(403, "Request rejected.");
  const jar = await cookies();
  let body: unknown;
  if (action === "login") {
    if (Number(request.headers.get("content-length") ?? 0) > 4096) return failure(400, "Invalid request.");
    const data = await readLoginBody(request);
    if (!data || typeof data !== "object" || !("username" in data) || !("password" in data) ||
        typeof data.username !== "string" || typeof data.password !== "string" ||
        data.username.length > 150 || data.password.length > 1024) return failure(400, "Invalid request.");
    const code = "code" in data ? data.code : undefined;
    if (code !== undefined && (typeof code !== "string" || code.length > 64)) return failure(400, "Invalid request.");
    body = { username: data.username, password: data.password, ...(code ? { code } : {}) };
  } else if (action === "refresh") {
    const refresh = jar.get("admin_refresh")?.value;
    if (!refresh) return failure(401, "Sign in required.");
    body = { refresh };
  }
  const access = jar.get("admin_access")?.value;
  let response = await authRequest(action as Action, body, access);
  if ((action === "logout" || action === "revoke-all") &&
      response && (response.status === 401 || response.status === 403)) {
    const refresh = jar.get("admin_refresh")?.value;
    if (refresh) {
      const rotated = await authRequest("refresh", { refresh });
      if (rotated?.ok) {
        const data: unknown = await rotated.json().catch(() => null);
        if (data && typeof data === "object" && "access" in data && "refresh" in data &&
            typeof data.access === "string" && typeof data.refresh === "string") {
          jar.set("admin_access", data.access, { ...cookieOptions, maxAge: accessMaxAge });
          jar.set("admin_refresh", data.refresh, { ...cookieOptions, maxAge: refreshMaxAge });
          response = await authRequest(action as Action, undefined, data.access);
        }
      }
    }
  }
  if (!response) return failure(503, "Service unavailable.");
  if (!response.ok) {
    const status = response.status === 429 ? 429 : response.status >= 500 ? 503 : 401;
    return failure(status, status === 503 ? "Service unavailable." : "Unable to authenticate.");
  }
  if (action === "login") {
    const data: unknown = await response.json().catch(() => null);
    if (data && typeof data === "object" && "two_factor_required" in data && data.two_factor_required === true) {
      return Response.json({ two_factor_required: true }, { headers: noStore });
    }
    if (!data || typeof data !== "object" || !("access" in data) || !("refresh" in data) ||
        typeof data.access !== "string" || typeof data.refresh !== "string") return failure(502, "Service unavailable.");
    jar.set("admin_access", data.access, { ...cookieOptions, maxAge: accessMaxAge });
    jar.set("admin_refresh", data.refresh, { ...cookieOptions, maxAge: refreshMaxAge });
    return Response.json({ ok: true }, { headers: noStore });
  }
  if (action === "refresh") {
    const data: unknown = await response.json().catch(() => null);
    if (!data || typeof data !== "object" || !("access" in data) || !("refresh" in data) ||
        typeof data.access !== "string" || typeof data.refresh !== "string") return failure(502, "Service unavailable.");
    jar.set("admin_access", data.access, { ...cookieOptions, maxAge: accessMaxAge });
    jar.set("admin_refresh", data.refresh, { ...cookieOptions, maxAge: refreshMaxAge });
  } else {
    jar.set("admin_access", "", { ...cookieOptions, maxAge: 0 });
    jar.set("admin_refresh", "", { ...cookieOptions, maxAge: 0 });
  }
  return Response.json({ ok: true }, { headers: noStore });
}
