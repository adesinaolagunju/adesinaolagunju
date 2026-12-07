/**
 * next/image loader. Cloudinary URLs get delivery transformations: f_auto (AVIF or WebP by browser), q_auto (or the
 * quality next/image asks for) and w_<width> with c_limit so the image is never upscaled. Other URLs are returned
 * unchanged. The output is always on https://res.cloudinary.com, and only for URLs that already are.
 */
const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/([a-zA-Z0-9_-]+)\/image\/upload\/([^?#]+)$/;

export function cloudinaryImageUrl(src: string, width: number, quality?: number): string {
  const match = CLOUDINARY.exec(src);
  if (!match) return src;
  const [, cloud, rest] = match;
  // Already transformed (a transformation segment comes first): leave it alone.
  if (/^[a-z]+_/.test(rest.split("/")[0])) return src;
  const safeWidth = Math.max(1, Math.round(width));
  const q = quality ? `q_${Math.min(100, Math.max(1, Math.round(quality)))}` : "q_auto";
  return `https://res.cloudinary.com/${cloud}/image/upload/f_auto,${q},w_${safeWidth},c_limit/${rest}`;
}

export default function cloudinaryLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  return cloudinaryImageUrl(src, width, quality);
}

/**
 * A 1200x630 JPEG crop of a Cloudinary image for link previews (JPEG: every crawler reads it). Other URLs are
 * returned unchanged.
 */
export function cloudinaryCropUrl(src: string, width = 1200, height = 630): string {
  const match = CLOUDINARY.exec(src);
  if (!match) return src;
  const [, cloud, rest] = match;
  if (/^[a-z]+_/.test(rest.split("/")[0])) return src;
  return `https://res.cloudinary.com/${cloud}/image/upload/c_fill,g_auto,w_${width},h_${height},f_jpg,q_auto/${rest}`;
}
