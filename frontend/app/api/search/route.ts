import { searchPublic } from "@/lib/public-search";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (q.length > 150) return Response.json({ error: "Query is too long." }, { status: 400, headers });
  const result = await searchPublic(q).catch(() => null);
  if (!result?.ok) return Response.json({ error: "Search unavailable." }, { status: 503, headers: { ...headers, "Retry-After": "30" } });
  return Response.json({ results: result.data.results.slice(0, 5) }, { headers });
}
