/**
 * Theme tokens shared by the public site and the Studio preview (phase R1).
 *
 * The backend derives and validates every token (`backend/core/theme.py`). This module only checks the shape again
 * (every value must be `#RRGGBB`, every font an allow-listed key) and turns tokens into CSS custom properties. Any
 * invalid value is replaced by the Original preset's value, so a bad response can never inject CSS or break the page.
 */

export const TOKEN_KEYS = [
  "primary", "on_primary", "heading", "accent", "accent_hover", "on_accent", "link", "highlight", "on_highlight",
  "bg", "surface", "surface_muted", "text", "muted", "line", "border", "focus",
  // Phase R3: status colours (errors, success, warnings), readable on the page and on cards in both modes.
  "danger", "success", "warning",
] as const;
export type TokenKey = (typeof TOKEN_KEYS)[number];
export type ThemeTokens = Record<TokenKey, string>;

/** Font keys the backend may send -> the CSS variable next/font sets in app/fonts.ts. */
export const FONT_VARIABLES = {
  montserrat: "--font-montserrat",
  inter: "--font-inter",
  playfair: "--font-playfair",
  sora: "--font-sora",
  dm_sans: "--font-dm-sans",
  fraunces: "--font-fraunces",
  lora: "--font-lora",
  space_grotesk: "--font-space-grotesk",
} as const;
export type FontKey = keyof typeof FONT_VARIABLES;
export const FONT_NAMES: Record<FontKey, string> = {
  montserrat: "Montserrat", inter: "Inter", playfair: "Playfair Display", sora: "Sora", dm_sans: "DM Sans",
  fraunces: "Fraunces", lora: "Lora", space_grotesk: "Space Grotesk",
};

export type PublicTheme = {
  preset: string;
  fonts: { heading: FontKey; body: FontKey; reading: FontKey };
  allow_dark_mode: boolean;
  light: ThemeTokens;
  dark: ThemeTokens;
};

/** The Original preset: identical to the stylesheet's own defaults in app/globals.css. */
export const ORIGINAL_THEME: PublicTheme = {
  preset: "original",
  fonts: { heading: "montserrat", body: "inter", reading: "playfair" },
  allow_dark_mode: true,
  light: {
    primary: "#14213D", on_primary: "#FAFAF7", heading: "#14213D", accent: "#167D4B", accent_hover: "#11663D",
    on_accent: "#FAFAF7", link: "#167D4B", highlight: "#E5B45A", on_highlight: "#14213D", bg: "#FAFAF7",
    surface: "#FFFFFF", surface_muted: "#F3F2EC", text: "#252A32", muted: "#5B616B", line: "#E3E1D9",
    border: "#687585", focus: "#167D4B", danger: "#A12D2D", success: "#11663D", warning: "#8A5D10",
  },
  dark: {
    primary: "#0A101E", on_primary: "#FAFAF7", heading: "#FAFAF7", accent: "#4CC38A", accent_hover: "#6AD3A0",
    on_accent: "#0B1220", link: "#4CC38A", highlight: "#E5B45A", on_highlight: "#0A101E", bg: "#0E1628",
    surface: "#16213A", surface_muted: "#1C2944", text: "#E6E8EC", muted: "#A9B0BC", line: "#263453",
    border: "#7D8AA0", focus: "#4CC38A", danger: "#F28B82", success: "#4CC38A", warning: "#E5B45A",
  },
};

const HEX = /^#[0-9a-fA-F]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isFontKey(value: unknown): value is FontKey {
  return typeof value === "string" && Object.hasOwn(FONT_VARIABLES, value);
}

export function cleanTokens(value: unknown, fallback: ThemeTokens): ThemeTokens {
  const source = isRecord(value) ? value : {};
  const result = { ...fallback };
  for (const key of TOKEN_KEYS) {
    const candidate = source[key];
    if (typeof candidate === "string" && HEX.test(candidate)) result[key] = candidate.toUpperCase();
  }
  return result;
}

/** A validated theme from an untrusted payload; anything missing or malformed falls back to Original. */
export function cleanTheme(value: unknown): PublicTheme {
  if (!isRecord(value)) return ORIGINAL_THEME;
  const fonts = isRecord(value.fonts) ? value.fonts : {};
  return {
    preset: typeof value.preset === "string" && /^[a-z_-]{1,20}$/.test(value.preset) ? value.preset : "original",
    fonts: {
      heading: isFontKey(fonts.heading) ? fonts.heading : ORIGINAL_THEME.fonts.heading,
      body: isFontKey(fonts.body) ? fonts.body : ORIGINAL_THEME.fonts.body,
      reading: isFontKey(fonts.reading) ? fonts.reading : ORIGINAL_THEME.fonts.reading,
    },
    allow_dark_mode: value.allow_dark_mode !== false,
    light: cleanTokens(value.light, ORIGINAL_THEME.light),
    dark: cleanTokens(value.dark, ORIGINAL_THEME.dark),
  };
}

/** `--color-on-primary: #FAFAF7; …` for one mode. */
export function tokenDeclarations(tokens: ThemeTokens): string {
  return TOKEN_KEYS.map((key) => `--color-${key.replaceAll("_", "-")}:${tokens[key]};`).join("");
}

function fontDeclarations(fonts: PublicTheme["fonts"]): string {
  return `--font-heading-face:var(${FONT_VARIABLES[fonts.heading]});--font-body-face:var(${FONT_VARIABLES[fonts.body]});` +
    `--font-reading-face:var(${FONT_VARIABLES[fonts.reading]});`;
}

/**
 * The stylesheet the root layout writes into <head>. Scoped to `.site-theme` (the public site's wrapper), so the
 * Studio keeps its own fixed look whatever the public theme is.
 */
export function themeStylesheet(theme: PublicTheme): string {
  const light = `.site-theme{${tokenDeclarations(theme.light)}${fontDeclarations(theme.fonts)}}`;
  if (!theme.allow_dark_mode) return light;
  return `${light}html[data-theme="dark"] .site-theme{${tokenDeclarations(theme.dark)}}` +
    `html{--site-dark-bg:${theme.dark.bg};}`;
}

/** Where the visitor's light/dark choice is remembered (this browser only). */
export const THEME_STORAGE_KEY = "site-colour-mode";

/**
 * Runs in <head> before the page paints: applies a remembered "dark" choice so there is no flash of the light theme.
 * Light is the default. The script is a fixed string apart from one boolean.
 */
export function colourModeScript(allowDark: boolean): string {
  if (!allowDark) return `try{document.documentElement.removeAttribute("data-theme")}catch(e){}`;
  return `try{if(localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})==="dark")` +
    `document.documentElement.setAttribute("data-theme","dark")}catch(e){}`;
}
