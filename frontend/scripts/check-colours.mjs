#!/usr/bin/env node
/**
 * Phase R3 colour guard: every colour on the site must come from a theme token, so the owner's theme and dark mode
 * reach everything. Fails (exit 1) on:
 *   1. a raw hex colour (#abc, #aabbcc, #aabbccdd) in app/, components/ or lib/, except
 *      - app/globals.css between the markers  / * tokens:start * /  and  / * tokens:end * /  (where tokens are defined);
 *      - the files in ALLOWED_FILES (each with its reason);
 *      - a line carrying the comment  colour-lint-allow: <reason>;
 *   2. a Tailwind palette colour utility (text-red-700, bg-white, border-slate-200 …) in any code file. Since phase R8
 *      this includes the Studio, which has its own light and dark mode built from the same tokens.
 *
 * Usage: node scripts/check-colours.mjs [--json]
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN = ["app", "components", "lib"];
const EXTENSIONS = new Set([".ts", ".tsx", ".css", ".mjs", ".js"]);

/** Files that may hold raw colours, and why. */
export const ALLOWED_FILES = {
  "lib/theme-tokens.ts": "the Original preset's token values, mirrored from backend/core/theme.py (validated, then written as CSS variables)",
  "lib/schema.generated.ts": "generated API types",
  "lib/og-card.tsx": "share images are rendered to PNG outside the page, where CSS variables do not exist (theme-aware share images: open item)",
  "app/opengraph-image.tsx": "share image, rendered to PNG outside the page",
  "app/twitter-image.tsx": "share image, rendered to PNG outside the page",
  "app/icon.tsx": "favicon, rendered to PNG outside the page",
  "app/apple-icon.tsx": "home-screen icon, rendered to PNG outside the page",
  "app/manifest.ts": "the web app manifest needs literal colours",
};

// A hex colour: '#' + 3, 4, 6 or 8 hex digits, not part of a longer word (so "#main-content" and "#abc123def" are not).
const HEX = /(^|[^\w&#/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const PALETTE = /(?<![\w-])(?:[a-z]+:)*(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?:\/\d+)?(?![\w-])/g;

function walk(directory) {
  const files = [];
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (EXTENSIONS.has(path.extname(name))) files.push(full);
  }
  return files;
}

/** Problems in one file's text. `relative` uses forward slashes from the frontend root. */
export function checkText(relative, text) {
  const errors = [];
  const notices = [];
  const allowedFile = Object.hasOwn(ALLOWED_FILES, relative);
  const isTokenSheet = relative === "app/globals.css";
  let inTokens = false;
  const isCode = /\.(tsx?|m?js)$/.test(relative);
  text.split("\n").forEach((line, index) => {
    const number = index + 1;
    if (isTokenSheet && line.includes("/* tokens:start */")) { inTokens = true; return; }
    if (isTokenSheet && line.includes("/* tokens:end */")) { inTokens = false; return; }
    if (line.includes("colour-lint-allow:")) return;
    if (!allowedFile && !inTokens) {
      for (const match of line.matchAll(HEX)) {
        errors.push({ file: relative, line: number, kind: "hex", value: match[0].slice(match[1].length) });
      }
    }
    if (isCode) {
      for (const match of line.matchAll(PALETTE)) {
        errors.push({ file: relative, line: number, kind: "palette", value: match[0] });
      }
    }
  });
  if (isTokenSheet && inTokens) errors.push({ file: relative, line: 0, kind: "marker", value: "tokens:start without tokens:end" });
  return { errors, notices };
}

export function checkProject(root = ROOT) {
  const errors = [];
  const notices = [];
  for (const directory of SCAN) {
    for (const file of walk(path.join(root, directory))) {
      const relative = path.relative(root, file).split(path.sep).join("/");
      const result = checkText(relative, readFileSync(file, "utf8"));
      errors.push(...result.errors);
      notices.push(...result.notices);
    }
  }
  return { errors, notices };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, notices } = checkProject();
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ errors, notices }, null, 2));
  } else {
    for (const item of errors) console.error(`${item.file}:${item.line}  ${item.kind === "hex" ? "raw hex colour" : item.kind === "palette" ? "Tailwind palette colour" : item.kind}  ${item.value}`);
    console.log(errors.length ? `\n${errors.length} colour problem(s). Use a theme token (var(--color-…) or bg-surface, text-muted …); see app/globals.css.`
      : "Colours: every colour comes from a theme token.");
  }
  process.exit(errors.length ? 1 : 0);
}
