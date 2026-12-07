import "server-only";
import { isPreviewDeployment } from "./deployment";

/**
 * IndexNow: tells Bing, Yandex, Seznam and Naver (and, through Bing, ChatGPT search and Copilot) that URLs changed.
 * Only from the production origin, never from a preview, and only with a key. The key is served as plain text at
 * /indexnow-key.txt so the engines can check the request.
 */
export const INDEXNOW_KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/;
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_MAX_URLS = 50;

/** The published pages a site-wide change (profile, settings, media, identity) can affect. */
export const SITE_WIDE_PATHS = ["/", "/about", "/experience", "/services", "/insights", "/work", "/gallery", "/initiatives", "/contact"];

type Env = Record<string, string | undefined>;

/** The configured key, or null when it is unset or malformed. */
export function indexNowKey(env: Env = process.env): string | null {
  const key = env.INDEXNOW_KEY ?? "";
  return INDEXNOW_KEY_PATTERN.test(key) ? key : null;
}

/** The production origin (https, not this machine), or null. */
export function productionOrigin(env: Env = process.env): string | null {
  try {
    const url = new URL(env.NEXT_PUBLIC_SITE_URL ?? "");
    if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash || url.username) return null;
    if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Where and with what key IndexNow may be sent, or null (no key, a preview, or not the production origin). */
export function indexNowTarget(env: Env = process.env): { origin: string; key: string } | null {
  const key = indexNowKey(env);
  const origin = productionOrigin(env);
  if (!key || !origin || isPreviewDeployment(env)) return null;
  return { origin, key };
}

/**
 * The public URLs a successful Studio write changes: the item, its list page and the home page, plus the topic,
 * album or initiative it belongs to. `payload` is the backend's response (or the item before a delete). Writes
 * that have no public output (contact, audit, analytics, overview) send nothing; unknown writes send the site-wide set.
 */
export function urlsForWrite(path: string, payload: unknown, origin: string): string[] {
  const data = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const slug = typeof data.slug === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(data.slug) ? data.slug : null;
  const nested = (key: string): string | null => {
    const value = data[key];
    const item = value && typeof value === "object" ? (value as Record<string, unknown>).slug : null;
    return typeof item === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(item) ? item : null;
  };
  const encoded = (value: string) => encodeURIComponent(value);
  const paths: string[] = [];
  if (/^\/api\/v1\/admin\/(?:contact|audit|analytics|overview)(?:\/|$)/.test(path)) return [];
  if (/^\/api\/v1\/admin\/writing\/articles(?:\/|$)/.test(path)) {
    if (slug) paths.push(`/insights/${encoded(slug)}`);
    paths.push("/insights");
    const topic = nested("topic");
    if (topic) paths.push(`/topics/${encoded(topic)}`);
  } else if (/^\/api\/v1\/admin\/portfolio\/projects(?:\/|$)/.test(path)) {
    if (slug) paths.push(`/work/${encoded(slug)}`);
    paths.push("/work");
  } else if (/^\/api\/v1\/admin\/gallery\/entries(?:\/|$)/.test(path)) {
    if (slug) paths.push(`/gallery/${encoded(slug)}`);
    paths.push("/gallery");
    const album = nested("album");
    if (album) paths.push(`/gallery/albums/${encoded(album)}`);
  } else if (/^\/api\/v1\/admin\/gallery\/albums(?:\/|$)/.test(path)) {
    if (slug) paths.push(`/gallery/albums/${encoded(slug)}`);
    paths.push("/gallery");
  } else if (/^\/api\/v1\/admin\/professional\/(?:initiatives|programmes|teaching|speaking|media)(?:\/|$)/.test(path)) {
    paths.push("/initiatives");
  } else if (/^\/api\/v1\/admin\/editorial\/services(?:\/|$)/.test(path)) {
    paths.push("/services");
  } else if (/^\/api\/v1\/admin\/editorial\/influences(?:\/|$)/.test(path)) {
    paths.push("/about");
  } else if (/^\/api\/v1\/admin\/career(?:\/|$)/.test(path)) {
    paths.push("/experience", "/about");
  } else if (/^\/api\/v1\/admin\/identity(?:\/|$)/.test(path)) {
    paths.push("/about");
  } else {
    // Profiles, settings, social links, media, privacy and any unknown write: every main page may change.
    paths.push(...SITE_WIDE_PATHS);
  }
  paths.push("/");
  const unique = [...new Set(paths)].slice(0, INDEXNOW_MAX_URLS);
  return unique.map((item) => new URL(item, origin).href);
}

/**
 * POST the URLs. Never throws: a network or engine failure is logged with its status only. Returns the HTTP status,
 * or null when nothing was sent.
 */
export async function submitIndexNow(target: { origin: string; key: string }, urls: string[],
  fetchImpl: typeof fetch = fetch): Promise<number | null> {
  const list = [...new Set(urls)].filter((url) => url.startsWith(`${target.origin}/`) || url === `${target.origin}/`)
    .slice(0, INDEXNOW_MAX_URLS);
  if (!list.length) return null;
  try {
    const response = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(target.origin).host, key: target.key,
        keyLocation: `${target.origin}/indexnow-key.txt`, urlList: list,
      }),
      redirect: "error", cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    console.info("indexnow_submitted", { status: response.status, urls: list.length });
    return response.status;
  } catch {
    console.error("indexnow_failed");
    return null;
  }
}
