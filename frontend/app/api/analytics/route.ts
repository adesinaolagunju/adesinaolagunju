const EVENTS = new Set(["page_view", "search_submit", "newsletter_subscribe", "contact_submit"]);
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const PATHS = [
  /^\/$/,
  new RegExp(`^/(?:about|profile|my-story|journey|philosophy|vision|education|experience|skills|certifications|resume|portfolio|writing|articles|gallery|initiatives|teaching|speaking|media|influences|services|search|knowledge|contact|newsletter|privacy)$`),
  new RegExp(`^/(?:articles|portfolio|gallery)/${SLUG}$`),
  new RegExp(`^/articles/(?:category|tag)/${SLUG}$`),
  /^\/(?:feed\.xml|feed\.json|llms\.txt|llms-full\.txt|sitemap\.xml)$/,
];

function sameOrigin(request: Request): boolean {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  try {
    return new URL(site).origin === new URL(request.url).origin &&
      request.headers.get("origin") === new URL(site).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const secret = process.env.ANALYTICS_INGEST_SECRET;
  if (!secret || !sameOrigin(request)) return new Response(null, { status: 204 });
  if ((request.headers.get("content-type") ?? "").split(";")[0] !== "application/json") {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (Buffer.byteLength(raw, "utf8") > 4096) return Response.json({ error: "Invalid request." }, { status: 400 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const payload = body as Record<string, unknown>;
  const event = payload.event;
  const path = payload.path;
  if (Object.keys(payload).length !== 2 || typeof event !== "string" || !EVENTS.has(event) ||
      typeof path !== "string" || path.length > 200 || !PATHS.some((pattern) => pattern.test(path))) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  // The backend compares its dedicated ingest secret in constant time.
  try {
    await fetch(new URL("/api/v1/public/analytics/event", process.env.BACKEND_URL ?? "http://localhost:8000"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Auth": secret,
        "User-Agent": request.headers.get("user-agent") ?? "",
      },
      body: JSON.stringify({ event, path }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Analytics must never affect the visitor experience.
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
