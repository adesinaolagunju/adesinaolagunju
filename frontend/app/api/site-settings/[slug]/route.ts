import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const headers = { "Cache-Control": "no-store" };
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    return Response.json({ error: "Not found." }, { status: 404, headers });
  }
  try {
    const url = new URL(`/api/v1/public/site-settings/${slug}`, publicBackendUrl);
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: publicAbortSignal() });
    if (response.status === 404) return Response.json({ error: "Not found." }, { status: 404, headers });
    if (!response.ok) return Response.json({ error: "Site settings unavailable." }, { status: 503, headers });
    return Response.json(await response.json(), { headers });
  } catch {
    return Response.json({ error: "Site settings unavailable." }, { status: 503, headers });
  }
}
