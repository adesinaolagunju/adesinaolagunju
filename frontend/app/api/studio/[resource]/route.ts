import { validMutation } from "@/lib/admin-auth";
import { boundedBody } from "@/lib/media-proxy";
import { collectionPath, isCollectionWrite } from "@/lib/studio-allowlist";
import { studioProxy, studioResponse } from "@/lib/studio-proxy";

export async function GET(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  const target = collectionPath(resource);
  if (!target) return Response.json({ error: "Not found." }, { status: 404 });
  const input = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  if (resource === "newsletter-subscribers") {
    for (const key of ["search", "status", "from", "to", "sort", "page"]) {
      const value = input.get(key);
      if (value) query.set(key, value.slice(0, 254));
    }
  }
  if (resource === "newsletter-suppressions") {
    for (const key of ["search", "reason", "page"]) {
      const value = input.get(key);
      if (value) query.set(key, value.slice(0, 254));
    }
  }
  if (resource === "newsletter-deliveries") {
    for (const key of ["search", "state", "campaign", "page"]) {
      const value = input.get(key);
      if (value) query.set(key, value.slice(0, 254));
    }
  }
  if (resource === "profiles") {
    for (const key of ["status", "search", "page"]) {
      const value = input.get(key);
      if (value) query.set(key, value.slice(0, 150));
    }
  }
  if (resource === "analytics") {
    const days = input.get("days");
    if (days && ["7", "30", "90"].includes(days)) query.set("days", days);
  }
  if (resource === "audit") {
    const days = input.get("days");
    const page = input.get("page");
    const action = input.get("action");
    const actor = input.get("actor");
    if (days && /^\d{1,4}$/.test(days)) query.set("days", days);
    if (page && /^[1-9]\d{0,4}$/.test(page)) query.set("page", page);
    if (action) query.set("action", action.slice(0, 80));
    if (actor) query.set("actor", actor.slice(0, 150));
  }
  if (resource === "identity" || resource === "social-links" || target.startsWith("/api/v1/admin/career/") || target.startsWith("/api/v1/admin/portfolio/")) {
    const profile = input.get("profile");
    if (profile && /^[1-9]\d{0,9}$/.test(profile)) query.set("profile", profile);
  }
  if (resource === "writing-articles") {
    const limits: Record<string, number> = { profile: 10, status: 12, category: 120, tag: 120, search: 150, sort: 12, page: 6, page_size: 2 };
    for (const [key, limit] of Object.entries(limits)) {
      const value = input.get(key);
      if (value) query.set(key, value.slice(0, limit));
    }
    const sort = query.get("sort");
    if (sort && !["updated", "title", "published", "featured"].includes(sort)) query.delete("sort");
  }
  if (resource === "writing-categories" || resource === "writing-tags") {
    for (const key of ["profile", "status", "search"]) {
      const value = input.get(key);
      if (value) query.set(key, value.slice(0, key === "search" ? 150 : 120));
    }
  }
  return studioResponse(await studioProxy("GET", `${target}?${query}`));
}

export async function POST(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  const target = collectionPath(resource);
  if (!target || !isCollectionWrite(resource)) return Response.json({ error: "Not found." }, { status: 404 });
  if (!await validMutation(request)) return Response.json({ error: "Request rejected." }, { status: 403 });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = await boundedBody(request);
  if (!body || body.byteLength > 65536) return Response.json({ error: "Invalid request." }, { status: 400 });
  return studioResponse(await studioProxy("POST", target, body));
}
