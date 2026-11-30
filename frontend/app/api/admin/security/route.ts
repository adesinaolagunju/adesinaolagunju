import { cookies } from "next/headers";
import { authRequest, validMutation, type Action } from "@/lib/admin-auth";

const noStore = { "Cache-Control": "no-store, private", "X-Robots-Tag": "noindex, nofollow" };
const failure = (status: number, message: string) => Response.json({ error: message }, { status, headers: noStore });
const CODE = /^[A-Za-z0-9-]{6,64}$/;
const PASSWORD = /^[\s\S]{1,1024}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Payload = { action: string; api: Action; body?: Record<string, string> };

function parsePayload(data: unknown): Payload | null {
  if (!data || typeof data !== "object") return null;
  const value = data as Record<string, unknown>;
  const password = value.password;
  const code = value.code;
  const sessionId = value.session_id;
  if (value.action === "setup" && typeof password === "string" && PASSWORD.test(password)) {
    return { action: value.action, api: "two-factor-setup", body: { password } };
  }
  if (value.action === "enable" && typeof code === "string" && CODE.test(code)) {
    return { action: value.action, api: "two-factor-enable", body: { code } };
  }
  if ((value.action === "disable" || value.action === "recovery") && typeof password === "string" &&
      typeof code === "string" && PASSWORD.test(password) && CODE.test(code)) {
    return { action: value.action, api: value.action === "disable" ? "two-factor-disable" : "two-factor-recovery",
             body: { password, code } };
  }
  if (value.action === "revoke-session" && typeof sessionId === "string" && UUID.test(sessionId)) {
    return { action: value.action, api: "session-revoke", body: { session_id: sessionId } };
  }
  return null;
}

function failureStatus(status: number): number {
  if (status === 401 || status === 403 || status === 400 || status === 429) return status;
  return status >= 500 ? 503 : 502;
}

export async function GET() {
  const access = (await cookies()).get("admin_access")?.value;
  if (!access) return failure(401, "Sign in required.");
  const response = await authRequest("security", undefined, access);
  if (!response) return failure(503, "Security settings unavailable.");
  if (!response.ok) return failure(failureStatus(response.status), "Security settings unavailable.");
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") return failure(502, "Security settings unavailable.");
  const value = data as Record<string, unknown>;
  const sessions = Array.isArray(value.sessions) ? value.sessions.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || !UUID.test(row.id) || typeof row.created_at !== "string" ||
        typeof row.expires_at !== "string" || typeof row.current !== "boolean") return [];
    return [{ id: row.id, created_at: row.created_at, expires_at: row.expires_at, current: row.current }];
  }) : [];
  return Response.json({
    two_factor_enabled: value.two_factor_enabled === true,
    pending_two_factor: value.pending_two_factor === true,
    recovery_codes_remaining: typeof value.recovery_codes_remaining === "number" ? value.recovery_codes_remaining : 0,
    sessions,
  }, { headers: noStore });
}

export async function POST(request: Request) {
  if (!await validMutation(request)) return failure(403, "Request rejected.");
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return failure(400, "Invalid request.");
  const data: unknown = await request.json().catch(() => null);
  const payload = parsePayload(data);
  if (!payload) return failure(400, "Invalid request.");
  const access = (await cookies()).get("admin_access")?.value;
  if (!access) return failure(401, "Sign in required.");
  const response = await authRequest(payload.api, payload.body, access);
  if (!response) return failure(503, "Security settings unavailable.");
  if (!response.ok) return failure(failureStatus(response.status), "Security settings unavailable.");
  if (payload.action !== "setup" && payload.action !== "recovery") {
    return Response.json({ ok: true }, { headers: noStore });
  }
  const result: unknown = await response.json().catch(() => null);
  if (!result || typeof result !== "object") return failure(502, "Security settings unavailable.");
  const value = result as Record<string, unknown>;
  if (!Array.isArray(value.recovery_codes) || !value.recovery_codes.every((code) => typeof code === "string" && /^[0-9A-F]{4}(-[0-9A-F]{4}){2}$/.test(code))) {
    return failure(502, "Security settings unavailable.");
  }
  const output: Record<string, unknown> = { recovery_codes: value.recovery_codes };
  if (payload.action === "setup") {
    if (typeof value.secret !== "string" || !/^[A-Z2-7]{32}$/.test(value.secret) ||
        typeof value.otpauth_uri !== "string" || !value.otpauth_uri.startsWith("otpauth://totp/")) {
      return failure(502, "Security settings unavailable.");
    }
    output.secret = value.secret;
    output.otpauth_uri = value.otpauth_uri;
  }
  return Response.json(output, { headers: noStore });
}
