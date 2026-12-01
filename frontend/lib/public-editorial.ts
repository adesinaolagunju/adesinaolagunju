import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";

export type EditorialItem = {
  name: string; slug: string; contribution: string; category: string; public_url: string;
  book_title?: string; book_url?: string; enquiry_url?: string; available?: boolean;
};
export async function getEditorial(kind: "influences" | "services"): Promise<EditorialItem[] | null> {
  await connection();
  try {
    const response = await fetch(new URL(`/api/v1/public/${kind}`, publicBackendUrl),
      { cache: "no-store", redirect: "error", signal: publicAbortSignal() });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("results" in data) || !Array.isArray(data.results)) return null;
    return data.results as EditorialItem[];
  } catch { return null; }
}
