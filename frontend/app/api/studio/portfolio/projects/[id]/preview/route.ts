import { studioProxy, studioResponse } from "@/lib/studio-proxy";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  return studioResponse(await studioProxy("GET", `/api/v1/admin/portfolio/projects/${id}/preview`));
}
