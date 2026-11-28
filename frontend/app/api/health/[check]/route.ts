import { getHealth, type HealthCheck } from "@/lib/api";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ check: string }> },
) {
  const { check } = await params;
  if (check !== "live" && check !== "ready") {
    return Response.json({ error: { code: "not_found", message: "Resource not found." } }, { status: 404 });
  }
  const result = await getHealth(check as HealthCheck);
  if (!result.ok) {
    return Response.json(
      { error: { code: result.code, message: result.message }, request_id: result.requestId ?? null },
      { status: result.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(result.data, { headers: { "Cache-Control": "no-store" } });
}
