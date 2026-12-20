import type { MetadataRoute } from "next";
import { getPublicSite } from "@/lib/public-site";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { monogram } from "@/lib/brand-icon";
import { brandColours } from "@/lib/brand-colours";

/** The web app manifest: the owner's name and the theme's colours (phase R12). No install prompts (display: browser). */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [result, colours] = await Promise.all([readPublicOrUnavailable(getPublicSite()), brandColours()]);
  const site = optionalPublic(result);
  const name = site?.display_name || "Home";
  return {
    name,
    short_name: monogram(name),
    description: site?.headline || name,
    start_url: "/",
    display: "browser",
    theme_color: colours.background,
    background_color: colours.page,
    icons: [
      { src: "/icon", sizes: "32x32", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
