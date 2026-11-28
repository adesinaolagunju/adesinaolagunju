import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const secureCookie = process.env.NODE_ENV === "production";
export const cookieOptions = { httpOnly: true, secure: secureCookie, sameSite: "lax" as const, path: "/" };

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
} as const;
export type Action = keyof typeof paths;

export async function authRequest(action: Action, body?: unknown, access?: string): Promise<Response | null> {
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!secret) return null;
  try {
    return await fetch(new URL(`/api/v1/admin/auth/${paths[action]}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      method: action === "me" ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Auth": secret,
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return null;
  }
}
