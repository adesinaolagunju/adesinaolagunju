import { studioRequest } from "@/lib/studio-client";
import type { MediaAsset } from "@/components/admin/media-library";

/**
 * Every media asset, keyed by id. The media detail has no GET, so thumbnails of existing covers and photos come
 * from the library list (all pages). One request set per call; callers keep the map for their screen.
 */
export async function loadMediaIndex(): Promise<Map<number, MediaAsset>> {
  const index = new Map<number, MediaAsset>();
  for (let page = 1; page <= 50; page += 1) {
    const data = await studioRequest<{ results: MediaAsset[]; has_more?: boolean }>(`/api/media?page=${page}`);
    for (const asset of data.results) index.set(asset.id, asset);
    if (!data.has_more) break;
  }
  return index;
}
