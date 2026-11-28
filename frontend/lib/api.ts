import "server-only";
import type { components } from "./schema.generated";

export type HealthCheck = "live" | "ready";
export type HealthResponse = components["schemas"]["Health"];

export type ApiResult =
  | { ok: true; data: HealthResponse }
  | { ok: false; status: number; code: string; message: string; requestId?: string };

const endpoints: Record<HealthCheck, string> = {
  live: "/api/v1/health/live",
  ready: "/api/v1/health/ready",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getHealth(check: HealthCheck): Promise<ApiResult> {
  const baseUrl = process.env.BACKEND_URL ?? "http://localhost:8000";
  try {
    const response = await fetch(new URL(endpoints[check], baseUrl), {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    const requestId = response.headers.get("x-request-id");
    const safeRequestId = requestId && uuid.test(requestId) ? requestId : undefined;
    if (!response.ok) {
      return {
        ok: false,
        status: response.status === 503 ? 503 : 502,
        code: "upstream_unavailable",
        message: "The service is temporarily unavailable.",
        requestId: safeRequestId,
      };
    }
    const data: unknown = await response.json();
    if (
      typeof data !== "object" || data === null ||
      !("status" in data) || data.status !== "ok" ||
      !("timestamp" in data) || typeof data.timestamp !== "string" ||
      !("request_id" in data) || typeof data.request_id !== "string" || !uuid.test(data.request_id)
    ) {
      return { ok: false, status: 502, code: "invalid_response", message: "The service returned an invalid response." };
    }
    return { ok: true, data: { status: "ok", timestamp: data.timestamp, request_id: data.request_id } };
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return {
      ok: false,
      status: timeout ? 504 : 502,
      code: timeout ? "upstream_timeout" : "upstream_unavailable",
      message: "The service is temporarily unavailable.",
    };
  }
}
