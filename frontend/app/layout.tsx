import type { Metadata, Viewport } from "next";
import { feedAlternates, rootIdentity, routeDescription, structuredOrigin } from "@/lib/seo";
import { websiteNode } from "@/lib/structured-data";
import { JsonLd } from "@/components/public/json-ld";
import { getPublicTheme } from "@/lib/public-theme";
import { colourModeScript, themeStylesheet } from "@/lib/theme-tokens";
import { fontVariables } from "./fonts";
import "./globals.css";

/**
 * Site-wide metadata from the published site and identity (cached). Titles and descriptions come from the owner's
 * content; the fallbacks use only the display name and headline. Pages add their own title (the template adds the name).
 */
export async function generateMetadata(): Promise<Metadata> {
  // The root metadata's own cached read (see rootIdentity). A failure falls back to the neutral name.
  const source = await rootIdentity().catch(() => null);
  const name = source?.name || "Home";
  const headline = source?.headline || "";
  const description = routeDescription([source?.description ?? "", headline], name);
  const verification: NonNullable<Metadata["verification"]> = {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    yandex: process.env.YANDEX_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  };
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3005"),
    title: { default: headline ? `${name} — ${headline}` : name, template: `%s | ${name}` },
    description,
    applicationName: name,
    openGraph: { siteName: name, locale: "en_GB", type: "website" },
    twitter: { card: "summary_large_image" },
    alternates: { types: feedAlternates(name) },
    verification,
  };
}

// The browser UI colour follows the theme's primary colour. Light is the default colour mode; dark mode is the
// visitor's own choice (the toggle), not the system setting, so the page-level colour scheme stays light here and
// `.site-theme` switches it to dark (globals.css).
export async function generateViewport(): Promise<Viewport> {
  const theme = await getPublicTheme();
  return { themeColor: theme.light.primary, colorScheme: "light" };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // The WebSite node is on every page (@id <origin>/#website); omitted when the owner or the origin is unknown.
  const source = await rootIdentity().catch(() => null);
  const origin = structuredOrigin();
  const website = origin && source?.name ? websiteNode(origin, source.name) : null;
  // The published theme (Studio > Appearance). Every value is #RRGGBB or an allow-listed font, checked in theme-tokens.
  const theme = await getPublicTheme();
  return (
    // data-theme is set before paint by the colour-mode script, so React must not treat it as a mismatch.
    <html lang="en" className={`${fontVariables} h-full antialiased`} suppressHydrationWarning>
      <head>
        <style id="site-theme" dangerouslySetInnerHTML={{ __html: themeStylesheet(theme) }} />
        <script id="site-colour-mode" dangerouslySetInnerHTML={{ __html: colourModeScript(theme.allow_dark_mode) }} />
      </head>
      <body className="min-h-full flex flex-col">{website && <JsonLd value={website} />}{children}</body>
    </html>
  );
}
