import type { Metadata, Viewport } from "next";
import { Inter, Montserrat, Playfair_Display } from "next/font/google";
import "./globals.css";

// Three families, self-hosted by next/font (no runtime requests to Google, no layout shift from fallbacks).
// Montserrat: headings and the wordmark. Inter: body and UI. Playfair Display: article titles and pull quotes only.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", adjustFontFallback: true });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700"], display: "swap", adjustFontFallback: true });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["600"], display: "swap", adjustFontFallback: true });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Personal website",
  description: "A personal website.",
};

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
