import { createHmac } from "node:crypto";
import { boundedBody } from "@/lib/media-proxy";

const ALLOWED = ["subscribe", "confirm", "unsubscribe", "replacement", "resend"];

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
  if (!ALLOWED.includes(action)) return Response.json({ error: "Not found." }, { status: 404, headers });
  let origin: string;
  try { origin = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").origin; }
  catch { return Response.json({ error: "Unavailable." }, { status: 503, headers }); }
  if (request.headers.get("origin") !== origin || !(request.headers.get("content-type") ?? "").startsWith("application/json"))
    return Response.json({ error: "Request rejected." }, { status: 403, headers });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 2048) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  // The backend never trusts arbitrary forwarding headers. Only this authenticated BFF sends a
  // client identifier, derived from the edge-provided peer address with a server-side secret.
  const secret = process.env.INTERNAL_AUTH_SECRET;
  const peer = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const clientId = secret ? createHmac("sha256", secret).update(peer).digest("hex") : "";
  const backendHeaders: Record<string, string> = { "Content-Type": "application/json" };
  if (secret && clientId) {
    backendHeaders["X-Internal-Auth"] = secret;
    backendHeaders["X-Newsletter-Client-Id"] = clientId;
  }
  try {
    const response = await fetch(new URL(`/api/v1/public/newsletter/${action}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      method: "POST", headers: backendHeaders, body: new Blob([new Uint8Array(body)]),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return Response.json({ ok: true }, { status: response.status, headers });
    const status = [400, 429].includes(response.status) ? response.status : 503;
    return Response.json({ error: status === 400 ? "Please check your details or link." : status === 429 ? "Please try again later." : "Newsletter is currently unavailable." }, { status, headers });
  } catch { return Response.json({ error: "Newsletter is currently unavailable." }, { status: 503, headers }); }
}
