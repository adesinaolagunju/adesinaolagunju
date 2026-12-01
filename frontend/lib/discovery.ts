import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";

export type RecordItem = { id: string; kind: "article" | "project" | "gallery"; title: string;
  summary: string; url: string; published: string; updated: string };
export type Discovery = { profile: { name: string; headline: string; bio: string; url: string }; records: RecordItem[] };

export async function discovery(): Promise<Discovery | null> {
  await connection();
  const slug = process.env.SITE_PROFILE_SLUG ?? "";
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return null;
  try {
    const response = await fetch(new URL(`/api/v1/public/discovery/${encodeURIComponent(slug)}`,
      publicBackendUrl), {
      cache: "no-store", redirect: "error", signal: publicAbortSignal(),
    });
    if (!response.ok) return null;
    const data = await response.json() as Discovery;
    return data.profile && Array.isArray(data.records) ? data : null;
  } catch { return null; }
}

export function xml(value: unknown): string {
  return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function text(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/[\u0000-\u001F]/g, "").trim();
}

export const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
