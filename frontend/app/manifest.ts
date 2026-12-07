import type { MetadataRoute } from "next";
import { getPublicSite } from "@/lib/public-site";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { monogram } from "@/lib/brand-icon";

/** The web app manifest: the owner's name and the brand colours. No install prompts (display: browser). */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const site = optionalPublic(await readPublicOrUnavailable(getPublicSite()));
  const name = site?.display_name || "Home";
  return {
    name,
    short_name: monogram(name),
    description: site?.headline || name,
    start_url: "/",
    display: "browser",
    theme_color: "#14213D",
    background_color: "#FAFAF7",
    icons: [
      { src: "/icon", sizes: "32x32", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
