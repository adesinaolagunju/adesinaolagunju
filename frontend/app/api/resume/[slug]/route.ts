import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
const HEADERS = { "Cache-Control": "private, no-store", "Content-Disposition": 'inline; filename="resume.pdf"' };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return Response.json({ error: "Not found." }, { status: 404, headers: HEADERS });
  try {
    const response = await fetch(new URL(`/api/v1/public/resume/${slug}/pdf`, publicBackendUrl), {
      cache: "no-store", redirect: "error", signal: publicAbortSignal(),
    });
    if (!response.ok || !(response.headers.get("content-type") ?? "").includes("application/pdf")) {
      return Response.json({ error: "Not available." }, { status: 404, headers: HEADERS });
    }
    return new Response(await response.arrayBuffer(), {
      status: 200,
      headers: { ...HEADERS, "Content-Type": "application/pdf" },
    });
  } catch {
    return Response.json({ error: "Not available." }, { status: 503, headers: HEADERS });
  }
}
