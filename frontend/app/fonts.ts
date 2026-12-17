import { DM_Sans, Fraunces, Inter, Lora, Montserrat, Playfair_Display, Sora, Space_Grotesk } from "next/font/google";

/*
 * Every font the theme can choose (Studio > Appearance), self-hosted by next/font. The keys match `FONT_VARIABLES` in
 * lib/theme-tokens.ts and `FONTS` in backend/core/theme.py. A browser only downloads a face the page actually uses.
 *
 * Inter, Montserrat and Playfair Display are the Original preset: unchanged weights, preloaded. The others are variable
 * fonts, not preloaded, used only when the owner picks a theme with them.
 */
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", adjustFontFallback: true });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700"], display: "swap", adjustFontFallback: true });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["600"], display: "swap", adjustFontFallback: true });
const sora = Sora({ variable: "--font-sora", subsets: ["latin"], display: "swap", preload: false });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap", preload: false });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], display: "swap", preload: false });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], display: "swap", preload: false });

/** Class names that define every font variable; set on <html>. */
export const fontVariables = [inter, montserrat, playfair, sora, dmSans, fraunces, lora, spaceGrotesk]
  .map((font) => font.variable).join(" ");
