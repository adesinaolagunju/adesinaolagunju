import { getResumePdf } from "@/lib/public-career";
import { connection } from "next/server";
import { isDeferred } from "@/lib/public-fetch";
const HEADERS = { "Cache-Control": "private, no-store", "Content-Disposition": 'inline; filename="resume.pdf"' };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return Response.json({ error: "Not found." }, { status: 404, headers: HEADERS });
  let result;
  try {
    result = await getResumePdf(slug);
  } catch {
    await connection();
    return Response.json({ error: "Not available." }, { status: 503, headers: { ...HEADERS, "Retry-After": "600" } });
  }
  if (isDeferred(result)) {
    await connection();
    return Response.json({ error: "Not available." }, { status: 503, headers: { ...HEADERS, "Retry-After": "600" } });
  }
  if (!result.ok) return Response.json({ error: "Not available." }, { status: 404, headers: HEADERS });
  return new Response(result.data.bytes, {
    status: 200,
    headers: { ...HEADERS, "Content-Type": "application/pdf" },
  });
}
