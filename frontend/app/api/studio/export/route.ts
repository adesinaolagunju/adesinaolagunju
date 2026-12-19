import { studioProxy } from "@/lib/studio-proxy";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

/**
 * Phase R11: downloads. `?profile=<id>&kind=all` (everything; `&messages=1` adds the inbox) or `kind=resume` (JSON
 * Resume). The file name comes from the backend; the browser saves the file instead of showing it.
 */
export async function GET(request: Request) {
  const input = new URL(request.url).searchParams;
  const profile = input.get("profile") ?? "";
  const kind = input.get("kind");
  if (!/^[1-9]\d{0,9}$/.test(profile) || (kind !== "all" && kind !== "resume")) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  const path = kind === "all"
    ? `/api/v1/admin/export?profile=${profile}${input.get("messages") === "1" ? "&messages=1" : ""}`
    : `/api/v1/admin/export/json-resume?profile=${profile}`;
  const response = await studioProxy("GET", path, undefined, 60000);
  if (!response) return Response.json({ error: "Studio unavailable." }, { status: 503, headers });
  if (!response.ok) return Response.json({ error: response.status === 401 || response.status === 403 ? "Sign in required." : "The export failed." },
    { status: response.status === 401 || response.status === 403 ? 401 : 503, headers });
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const name = /^attachment; filename="[a-z0-9-]{1,140}\.json"$/.test(disposition) ? disposition : 'attachment; filename="site-export.json"';
  return new Response(await response.arrayBuffer(), { headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": name } });
}
