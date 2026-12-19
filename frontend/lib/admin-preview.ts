import "server-only";
import { cookies } from "next/headers";
import { detail } from "@/lib/public-portfolio";
import type { ReadingArticle } from "@/lib/public-articles";
import { toReadingArticle } from "@/lib/admin-preview-shape";
import type { PublicProjectDetail } from "@/lib/portfolio";

/**
 * Phase R9: the saved draft of a case study or article, read on the server with the owner's session, in the public
 * page shape, for the Studio's side-by-side preview (app/(admin)/admin/embed). Never cached.
 */
type Result<T> = { ok: true; data: T } | { ok: false; reason: "signed-out" | "not-found" | "unavailable" };

async function adminRead(path: string): Promise<Result<unknown>> {
  const access = (await cookies()).get("admin_access")?.value;
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!access || !secret) return { ok: false, reason: "signed-out" };
  try {
    const response = await fetch(new URL(path, process.env.BACKEND_URL ?? "http://localhost:8001"), {
      headers: { "X-Internal-Auth": secret, Authorization: `Bearer ${access}` },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401 || response.status === 403) return { ok: false, reason: "signed-out" };
    if (response.status === 404) return { ok: false, reason: "not-found" };
    if (!response.ok) return { ok: false, reason: "unavailable" };
    return { ok: true, data: await response.json() };
  } catch { return { ok: false, reason: "unavailable" }; }
}

export function validId(id: string): boolean {
  return /^[1-9]\d{0,9}$/.test(id);
}

export async function previewProject(id: string): Promise<Result<PublicProjectDetail>> {
  const result = await adminRead(`/api/v1/admin/portfolio/projects/${id}/preview`);
  if (!result.ok) return result;
  const project = detail(result.data);
  return project ? { ok: true, data: project } : { ok: false, reason: "unavailable" };
}

export async function previewArticle(id: string): Promise<Result<ReadingArticle>> {
  const result = await adminRead(`/api/v1/admin/writing/articles/${id}/preview`);
  if (!result.ok) return result;
  const article = toReadingArticle(result.data);
  return article ? { ok: true, data: article } : { ok: false, reason: "unavailable" };
}

export const PREVIEW_MESSAGE: Record<"signed-out" | "not-found" | "unavailable", string> = {
  "signed-out": "Sign in to the Studio again to see the preview.",
  "not-found": "This item no longer exists.",
  unavailable: "The preview is unavailable right now. Use Refresh to try again.",
};
