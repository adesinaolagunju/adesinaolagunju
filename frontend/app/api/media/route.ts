import { validMutation } from "@/lib/admin-auth";
import { boundedBody, mediaProxy } from "@/lib/media-proxy";

const headers = { "Cache-Control": "private, no-store" };
const error = (status: number, message: string) => Response.json({ error: message }, { status, headers });

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  const visibility = input.get("visibility");
  if (visibility === "public" || visibility === "private") query.set("visibility", visibility);
  const search = input.get("search");
  if (search) query.set("search", search.slice(0, 100));
  const page = input.get("page");
  if (page && /^[1-9]\d{0,5}$/.test(page)) query.set("page", page);
  const pageSize = input.get("page_size");
  if (pageSize && /^[1-9]\d{0,2}$/.test(pageSize)) query.set("page_size", pageSize);
  const response = await mediaProxy("GET", `/api/v1/admin/media?${query}`);
  if (!response) return error(401, "Session unavailable.");
  if (!response.ok) return error(response.status === 403 ? 401 : 503, "Media library unavailable.");
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object" || !("results" in data) || !Array.isArray(data.results)) return error(502, "Media library unavailable.");
  return Response.json(data, { headers });
}

export async function POST(request: Request) {
  if (!await validMutation(request)) return error(403, "Request rejected.");
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;")) return error(400, "Invalid upload.");
  const body = await boundedBody(request);
  if (!body) return error(413, "Upload is too large or invalid.");
  const response = await mediaProxy("POST", "/api/v1/admin/media", body, contentType);
  if (!response) return error(503, "Media library unavailable.");
  if (response.status === 409) {
    const conflict: unknown = await response.json().catch(() => null);
    const existing = conflict && typeof conflict === "object" && "existing" in conflict && conflict.existing && typeof conflict.existing === "object"
      ? conflict.existing : null;
    if (existing) return Response.json({ error: "This image is already in the library.", existing }, { status: 409, headers });
  }
  if (!response.ok) {
    const status = response.status === 409 ? 409 : response.status === 400 ? 400 : response.status === 403 ? 401 : 503;
    return error(status, status === 409 ? "This image already exists." : status === 400 ? "Invalid image or metadata." : "Media library unavailable.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") return error(502, "Media library unavailable.");
  return Response.json(data, { status: 201, headers });
}
