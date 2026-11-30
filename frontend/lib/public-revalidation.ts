import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";

// Only fixed paths are invalidated: neither untrusted input nor private data becomes a tag.
const paths = [
  "/", "/about", "/profile", "/my-story", "/journey", "/philosophy", "/vision",
  "/education", "/experience", "/skills", "/certifications", "/resume",
  "/portfolio", "/portfolio/[slug]", "/writing", "/articles", "/articles/[slug]",
  "/articles/category/[slug]", "/articles/tag/[slug]", "/gallery", "/gallery/[slug]",
  "/initiatives", "/teaching", "/speaking", "/media", "/influences", "/services",
  "/search", "/knowledge", "/sitemap.xml", "/sitemaps/[name]", "/feed.xml",
  "/feed.json", "/llms.txt", "/llms-full.txt",
] as const;

const publicationPath = /^\/api\/v1\/admin\/(?:profiles|identity|career|portfolio|writing|gallery|professional|editorial)(?:\/|$)/;
export const PUBLIC_CACHE_TAGS = [
  "public:profile", "public:identity", "public:career", "public:portfolio",
  "public:article", "public:gallery", "public:professional", "public:editorial",
  "public:slug-redirects", "public:homepage", "public:search", "public:sitemap", "public:feeds",
] as const;

/** Best-effort local invalidation after an authenticated BFF mutation succeeds. */
export function revalidatePublicAfterWrite(path: string): void {
  if (!publicationPath.test(path)) return;
  let failures = 0;
  for (const route of paths) {
    let done = false;
    for (let attempt = 0; attempt < 2 && !done; attempt += 1) {
      try {
        if (route.includes("[")) revalidatePath(route, "page");
        else revalidatePath(route);
        done = true;
      } catch {
        if (attempt === 1) failures += 1;
      }
    }
  }
  for (const tag of PUBLIC_CACHE_TAGS) {
    let done = false;
    for (let attempt = 0; attempt < 2 && !done; attempt += 1) {
      try {
        revalidateTag(tag, { expire: 0 });
        done = true;
      } catch {
        if (attempt === 1) failures += 1;
      }
    }
  }
  // No request body, slug, user identity, credentials or content is logged.
  if (failures) console.error("public_revalidation_failed", { failedPaths: failures });
  else console.info("public_revalidation_requested");
}
