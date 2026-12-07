import type { Metadata, Viewport } from "next";
import { getPublicSite } from "@/lib/public-site";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { clipDescription, feedAlternates, getStructuredIdentity } from "@/lib/seo";
import { Inter, Montserrat, Playfair_Display } from "next/font/google";
import "./globals.css";

// Three families, self-hosted by next/font (no runtime requests to Google, no layout shift from fallbacks).
// Montserrat: headings and the wordmark. Inter: body and UI. Playfair Display: article titles and pull quotes only.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", adjustFontFallback: true });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700"], display: "swap", adjustFontFallback: true });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["600"], display: "swap", adjustFontFallback: true });

/**
 * Site-wide metadata from the published site and identity (cached). Titles and descriptions come from the owner's
 * content; the fallbacks use only the display name and headline. Pages add their own title (the template adds the name).
 */
export async function generateMetadata(): Promise<Metadata> {
  const site = optionalPublic(await readPublicOrUnavailable(getPublicSite()));
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  const name = site?.display_name || "Home";
  const headline = site?.headline || "";
  const description = clipDescription(identity?.description || [name, headline].filter(Boolean).join(" — "));
  const verification: NonNullable<Metadata["verification"]> = {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    yandex: process.env.YANDEX_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  };
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: headline ? `${name} — ${headline}` : name, template: `%s | ${name}` },
    description,
    applicationName: name,
    openGraph: { siteName: name, locale: "en_GB", type: "website" },
    twitter: { card: "summary_large_image" },
    alternates: { types: feedAlternates(name) },
    verification,
  };
}

// Light mode only for launch: the theme colour and colour scheme are fixed.
export const viewport: Viewport = {
  themeColor: "#14213D",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${montserrat.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
