import "server-only";
import { getPublicTheme } from "@/lib/public-theme";

/**
 * Phase R12: the colours for images rendered outside the page (share cards, browser icons, the app manifest), where
 * CSS variables don't exist. They follow the published theme, like the site:
 * - `background`: the theme's primary colour (the hero and footer colour);
 * - `text`: readable on it (the engine guarantees 4.5:1);
 * - `accent`: the highlight colour (at least 3:1 on the primary colour; used for large text and rules only);
 * - `page`: the page background (the manifest's background colour).
 * Without a theme row, or when the backend can't be read, these are the Original preset's colours.
 */
export type BrandColours = { background: string; text: string; accent: string; page: string };

export async function brandColours(): Promise<BrandColours> {
  const { light } = await getPublicTheme();
  return { background: light.primary, text: light.on_primary, accent: light.highlight, page: light.bg };
}
