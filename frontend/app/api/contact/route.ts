import { boundedBody } from "@/lib/media-proxy";

const headers = { "Cache-Control": "no-store" };
export async function POST(request: Request) {
  let site: string;
  try { site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").origin; }
  catch { return Response.json({ error: "Contact unavailable." }, { status: 503, headers }); }
  if (request.headers.get("origin") !== site || !(request.headers.get("content-type") ?? "").startsWith("application/json"))
    return Response.json({ error: "Request rejected." }, { status: 403, headers });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 8192) return Response.json({ error: "Invalid submission." }, { status: 400, headers });
  try {
    const response = await fetch(new URL("/api/v1/public/contact", process.env.BACKEND_URL ?? "http://localhost:8000"), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: new Blob([new Uint8Array(body)]),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (response.status === 202) return Response.json({ accepted: true }, { status: 202, headers });
    const status = response.status === 429 ? 429 : response.status === 400 ? 400 : 503;
    return Response.json({ error: status === 429 ? "Please wait before trying again." :
      status === 400 ? "Please check your details and consent." : "Contact is unavailable. Please try again." }, { status, headers });
  } catch { return Response.json({ error: "Contact is unavailable. Please try again." }, { status: 503, headers }); }
}
