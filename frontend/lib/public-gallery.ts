import "server-only";
import { connection } from "next/server";

export type GalleryPhoto = {
  slug: string; title: string; caption: string; story: string; alt: string; url: string | null;
  width: number; height: number; location: string; credit: string; date_precision: string;
  date_year: number | null; date_month: number | null; date_day: number | null;
};
export type GalleryData = { entries: GalleryPhoto[]; categories: { slug: string; name: string }[]; albums: { slug: string; name: string }[] };

export async function galleryFetch(path = ""): Promise<unknown> {
  await connection();
  try {
    const response = await fetch(new URL(`/api/v1/public/gallery${path}`, process.env.BACKEND_URL ?? "http://localhost:8000"),
      { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
