import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const secureCookie = process.env.NODE_ENV === "production";
export const cookieOptions = { httpOnly: true, secure: secureCookie, sameSite: "lax" as const,
                               path: "/", priority: "high" as const };

export async function validMutation(request: Request): Promise<boolean> {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  let origin: string;
  try {
    origin = new URL(site).origin;
  } catch {
    return false;
  }
  if (request.headers.get("origin") !== origin) return false;
  const expected = (await cookies()).get("admin_csrf")?.value ?? "";
  const supplied = request.headers.get("x-csrf-token") ?? "";
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === 64 && a.length === b.length && timingSafeEqual(a, b);
}

const paths = {
  login: "login",
  refresh: "refresh",
  logout: "logout",
  me: "me",
  "revoke-all": "revoke-all",
  security: "security",
  "session-revoke": "sessions/revoke",
  "two-factor-setup": "two-factor/setup",
  "two-factor-enable": "two-factor/enable",
  "two-factor-disable": "two-factor/disable",
  "two-factor-recovery": "two-factor/recovery-codes",
} as const;
export type Action = keyof typeof paths;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// A cold backend/database can take longer than five seconds for the first
// sign-in (connection setup plus the session write). Keep the wait bounded but
// long enough that a successful login is not aborted after Django has already
// created the session. Operators can tune it with AUTH_UPSTREAM_TIMEOUT_MS.
const configuredTimeout = Number(process.env.AUTH_UPSTREAM_TIMEOUT_MS);
const authTimeout = clamp(Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : 15_000, 1_000, 60_000);
const readTimeout = Math.min(authTimeout, 8_000);

export async function authRequest(action: Action, body?: unknown, access?: string): Promise<Response | null> {
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!secret) return null;
  const read = action === "me" || action === "security";
  try {
    return await fetch(new URL(`/api/v1/admin/auth/${paths[action]}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      method: read ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Auth": secret,
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(read ? readTimeout : authTimeout),
    });
  } catch {
    return null;
  }
}
