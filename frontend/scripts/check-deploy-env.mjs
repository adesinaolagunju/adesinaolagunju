#!/usr/bin/env node
// Deploy-environment check, run by vercel.json before the production build. A production build must wait for the
// backend (no SKIP_BACKEND_WAIT), must be indexable (no PREVIEW_NOINDEX), and must talk to a deployed backend over https
// (never this machine). Preview deployments are reported, never failed here: they stay noindex by design.
const PREVIEW_FLAGS = ["1", "true", "yes", "on"];
const LOCAL = ["localhost", "127.0.0.1", "::1", "[::1]"];

/** The deployment kind from Vercel's own variable: "production", "preview", or "local" (no VERCEL_ENV). */
export function deploymentKind(env) {
  if (env.VERCEL_ENV === "production") return "production";
  if (env.VERCEL_ENV === "preview") return "preview";
  return "local";
}

function url(value) {
  try { return new URL(value); } catch { return null; }
}

/** Problems (fail the build) and warnings (printed) for the given environment. Pure, so it is unit tested. */
export function deployProblems(env) {
  const problems = [];
  const warnings = [];
  const kind = deploymentKind(env);
  if (kind === "preview") {
    if (!PREVIEW_FLAGS.includes(String(env.PREVIEW_NOINDEX ?? "").toLowerCase())) {
      warnings.push("Preview without PREVIEW_NOINDEX: robots and the head rely on VERCEL_ENV=preview alone.");
    }
    return { kind, problems, warnings };
  }
  if (kind !== "production") return { kind, problems, warnings };
  if (env.SKIP_BACKEND_WAIT) {
    problems.push("SKIP_BACKEND_WAIT is set on a production build: the build would ship pages that render on request.");
  }
  if (PREVIEW_FLAGS.includes(String(env.PREVIEW_NOINDEX ?? "").toLowerCase())) {
    problems.push("PREVIEW_NOINDEX is on for production: every page and robots.txt would say noindex, Disallow: /.");
  }
  for (const name of ["BACKEND_URL", "PUBLIC_BACKEND_URL"]) {
    const value = env[name];
    if (!value) continue;
    const parsed = url(value);
    if (!parsed) problems.push(`${name} is not a URL.`);
    else if (parsed.protocol !== "https:") problems.push(`${name} must be https in production.`);
    else if (LOCAL.includes(parsed.hostname)) problems.push(`${name} points at this machine, not the deployed API.`);
  }
  if (!env.BACKEND_URL) problems.push("BACKEND_URL is not set.");
  // Phase R11: optional. Without it the site shows the primary profile chosen in Studio › Settings › Site.
  if (env.SITE_PROFILE_SLUG && !/^[a-zA-Z0-9_-]{1,120}$/.test(env.SITE_PROFILE_SLUG)) problems.push("SITE_PROFILE_SLUG is not a valid profile slug.");
  if (!env.INDEXNOW_KEY) warnings.push("INDEXNOW_KEY is not set: IndexNow stays off (set it to notify Bing and Yandex).");
  return { kind, problems, warnings };
}

async function main() {
  const { kind, problems, warnings } = deployProblems(process.env);
  for (const warning of warnings) console.warn(`warning: ${warning}`);
  if (problems.length) {
    for (const problem of problems) console.error(`error: ${problem}`);
    process.exit(1);
  }
  console.log(`Deploy environment passes for ${kind}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
