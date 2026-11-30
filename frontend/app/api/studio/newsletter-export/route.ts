import { studioProxy } from "@/lib/studio-proxy";

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const key of ["search", "status", "from", "to", "sort"]) {
    const value = input.get(key);
    if (value) query.set(key, value.slice(0, 254));
  }
  const response = await studioProxy("GET", `/api/v1/admin/newsletter/subscribers/export?${query}`);
  if (!response?.ok) return Response.json({ error: "Export unavailable." }, { status: response?.status === 401 ? 401 : 503,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
  return new Response(response.body, { headers: { "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="subscribers.csv"', "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow" } });
}
