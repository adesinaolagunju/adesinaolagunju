import "server-only";

/**
 * Phase R11 part 3: server-side calls to the backend's first-run setup endpoints. They are internal: only this
 * server holds INTERNAL_AUTH_SECRET. The setup token itself is typed by the new owner and checked by the backend.
 */
export const SETUP_ACTIONS = ["status", "check", "complete"] as const;
export type SetupAction = (typeof SETUP_ACTIONS)[number];

export function isSetupAction(value: string): value is SetupAction {
  return (SETUP_ACTIONS as readonly string[]).includes(value);
}

export async function setupRequest(action: SetupAction, body?: unknown): Promise<Response | null> {
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!secret) return null;
  try {
    return await fetch(new URL(`/api/v1/admin/setup/${action}`, process.env.BACKEND_URL ?? "http://localhost:8001"), {
      method: action === "status" ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Auth": secret },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
      redirect: "error",
      // Creating the account hashes a password and writes several rows on a possibly cold database.
      signal: AbortSignal.timeout(action === "complete" ? 30_000 : 10_000),
    });
  } catch {
    return null;
  }
}
