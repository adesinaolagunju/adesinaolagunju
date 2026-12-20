import { validMutation } from "@/lib/admin-auth";
import { isSetupAction, setupRequest } from "@/lib/setup";

/**
 * Phase R11 part 3: the browser side of the first-run setup wizard.
 * GET  /api/setup/status            → { state: "open" | "closed" | "unconfigured" }
 * POST /api/setup/check | complete  → passed to the backend (same-origin and CSRF checked here first).
 */
const noStore = { "Cache-Control": "no-store, private" };
const MAX_BODY = 16 * 1024;
const failure = (status: number, message: string) => Response.json({ error: message }, { status, headers: noStore });
const STATES = new Set(["open", "closed", "unconfigured"]);

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return null;
  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return null;
  try {
    const data: unknown = JSON.parse(text);
    return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action !== "status") return failure(404, "Not found.");
  const response = await setupRequest("status");
  if (!response?.ok) return failure(response?.status === 429 ? 429 : 503, "Service unavailable.");
  const data: unknown = await response.json().catch(() => null);
  const state = data && typeof data === "object" && "state" in data ? data.state : null;
  if (typeof state !== "string" || !STATES.has(state)) return failure(502, "Service unavailable.");
  return Response.json({ state }, { headers: noStore });
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action === "status" || !isSetupAction(action)) return failure(404, "Not found.");
  if (!await validMutation(request)) return failure(403, "Request rejected. Reload the page and try again.");
  const body = await readBody(request);
  if (!body) return failure(400, "Invalid request.");
  const response = await setupRequest(action, body);
  if (!response) return failure(503, "The server did not answer. Try again in a minute.");
  if (response.status >= 500) return failure(503, "The server did not answer. Try again in a minute.");
  if (response.status === 429) return failure(429, "Too many attempts. Wait a minute and try again.");
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") return failure(502, "The server did not answer. Try again in a minute.");
  return Response.json(data, { status: response.status, headers: noStore });
}
