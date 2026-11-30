import { searchPublic } from "@/lib/public-search";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (q.length > 150) return Response.json({ error: "Query is too long." }, { status: 400, headers });
  const data = await searchPublic(q);
  if (!data) return Response.json({ error: "Search unavailable." }, { status: 503, headers });
  return Response.json({ results: data.results.slice(0, 5) }, { headers });
}
