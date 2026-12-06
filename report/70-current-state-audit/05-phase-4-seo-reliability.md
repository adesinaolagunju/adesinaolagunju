# Phase 4: SEO reliability (caching and failure behaviour)

Branch: `restructure/phase-4-seo-reliability` (from Phase 3, `313c23e`). Not pushed, not deployed.

## Summary

- Public reads are cached with `'use cache'`, tags, and a `public` cache profile (revalidate 15 min, expire 30 days).
- A backend outage no longer produces soft-200 "not available" pages, and no longer returns 404 for a known item.
- Known articles, case studies and photos are prerendered at build (when the backend answers), so they are served without any backend request.
- Studio and media writes expire the affected public tags (`expire: 0`).
- Not achieved, measured and reported below: a real 404 for unknown slugs and a real 5xx for an outage, on dynamic pages. Next streams those pages, so the status is already 200 by the time the failure happens.

## Cache design

| Piece | Where | What it does |
|---|---|---|
| `publicFetch` helper | `frontend/lib/public-fetch.ts` | One read path. 2xx with valid payload → `{ok:true,data}`. 400/404/410 → `{ok:false,notFound:true}`. 5xx, 429, other 4xx, network error, timeout, bad payload → throws `UpstreamUnavailableError`. `fetchPublic` returns a deferred marker instead of throwing during `next build` only (see below). |
| `requirePublic` / `optionalPublic` / `readPublic` | same file | `requirePublic` → `notFound()` on a backend 404. `optionalPublic` → `null` for JSON-LD and metadata. `readPublic` → awaits a cached read from a render path and defers that render to request time when the read is deferred during build. |
| Tags | `frontend/lib/public-tags.ts` | `public:all` on every cached public read, plus `public:site`, `public:identity`, `public:career`, `public:portfolio`, `public:articles`, `public:gallery`, `public:professional`, `public:editorial`, `public:discovery`. Each cached function lists every tag it depends on, because a cached outer entry does not re-run inner cached functions. |
| Cache profile | `frontend/next.config.ts` | `cacheLife.public = { stale: 300, revalidate: 900, expire: 2592000 }`. Build-time test hook `PUBLIC_CACHE_REVALIDATE_SECONDS` (unset in production). |
| Cached reads | `lib/public-*.ts`, `lib/seo.ts`, `lib/discovery.ts` | Each is `'use cache'`, tagged, and calls `cacheLife` once per invocation (`cacheLife({stale:0,revalidate:0,expire:1})` for a build deferral, `"public"` otherwise). |
| Dynamic reads | `lib/public-search.ts` | `connection()` and `no-store`, by design. Search is visitor input and is not cached. |
| Build-time deferral | `fetchPublic`, `readPublic`, discovery routes | During `next build` only (`NEXT_PHASE === "phase-production-build"`), an unreachable backend returns a hole-marked deferral. `readPublic` then calls `connection()`, which never resolves during prerendering, so that route is rendered at request time. At request time the same read throws as usual. |
| Known detail prerender | `generateStaticParams` in `app/(public)/{articles,portfolio,gallery}/[slug]/page.tsx`, `staticSlugParams` in `lib/discovery.ts` | Lists the published slugs from the discovery feed. With no slugs, or the backend unavailable, returns a placeholder `.placeholder` (Cache Components rejects an empty list). The placeholder fails the slug validators, so it never calls the backend. |

Why the deferral: a throw inside a `'use cache'` fill during prerender fails the whole build. Before this change the build did not depend on the backend at all; without the deferral, a sleeping backend would block every deploy. Verified: `next build` with the backend unreachable succeeds (`frontend/.next` built with the fixture stopped), and the default build with the backend up succeeds.

## Route rendering (production build, backend up)

From `next build` (`○` static, `◐` partial prerender with dynamic holes, `ƒ` dynamic):

| Route | Mode | Notes |
|---|---|---|
| `/`, `/about`, `/profile`, `/experience`, `/education`, `/certifications`, `/skills`, `/resume`, `/portfolio`, `/knowledge`, `/contact`, `/privacy`, `/vision`, `/journey`, `/my-story`, `/philosophy`, `/initiatives`, `/teaching`, `/speaking`, `/media`, `/influences`, `/services` | ○ | Prerendered with build-time data. Served from the prerendered copy during an outage. |
| `/articles/fixture-article` (known slug), `/gallery/fixture-photograph`, `/portfolio/fixture-project` | ○ | Known published slugs, from `generateStaticParams`. |
| `/articles/[slug]`, `/gallery/[slug]`, `/portfolio/[slug]`, `/articles/category/[slug]`, `/articles/tag/[slug]` | ◐ | Other slugs render on request, then cache. |
| `/articles`, `/gallery`, `/writing` | ƒ | Read `searchParams`, so always dynamic. |
| `/search` | ◐ | Dynamic results inside `Suspense`. |
| `/sitemap.xml`, `/feed.xml`, `/feed.json`, `/llms.txt`, `/llms-full.txt` | ○ | Prerendered from discovery. |
| `/sitemaps/[name]`, `/robots.txt`, `/api/*` | ƒ | |

Backend down at build (final default build, fixture stopped): 13 static (`○`), 60 dynamic (`ƒ`), 9 partial (`◐`) across all routes, and the build succeeds. Public routes whose data is read during prerendering are rendered per request instead, and their data is cached on first use.

## Measured status codes (`next start`, fixture backend)

`curl -s -D -` against production. "Fresh" means a new server process, so nothing is in the in-memory cache.

| Case | Status | Body / headers | Notes |
|---|---|---|---|
| Known article / photo / case study, backend up | 200 | Full content | |
| Unknown article, photo, case study, backend up | **200** | No content, `robots: noindex` | **Not 404.** See unsure item 1. |
| `/nope-nothing` (no route), backend up | 404 | "Page not found." | |
| Backend 503, known article detail, fresh (prerendered) | 200 | Full content | `curl` 0.003 s |
| Backend 503, `/about`, `/knowledge`, `/contact`, `/privacy` (prerendered), fresh | 200 | Full content | |
| Backend 503, `/feed.xml`, `/sitemap.xml`, `/llms.txt`, fresh | 200 | Prerendered content | |
| Backend 503, `/sitemaps/pages.xml`, fresh (nothing cached) | **503** | `Retry-After: 600`, "Discovery unavailable" | As required. |
| Backend 503, warm `/articles`, `/gallery` (cached) | 200 | Full content, same byte size as healthy | Cache served during outage. |
| Backend network reset, warm `/articles` | 200 | Full content | |
| Backend 503, fresh, `/articles` (dynamic, uncached) | **200** | Blank body, `robots: noindex` | **Not acceptable.** See unsure item 2. |
| Backend 503, fresh, `/gallery`, `/writing` (dynamic, uncached) | **200** | Blank body, `robots: noindex` | Same. |
| Backend 503, fresh, `/gallery/fixture-photograph`, `/portfolio/fixture-project` | **200 after 8 s+ stall** | Stream never completed in 60 s | **Open defect**, see unsure item 3. |
| Backend 503, fresh, unknown slug | 404 (run B) and 200 (later run) | `robots: noindex` | Inconsistent across runs, not explained. See unsure item 4. |
| Backend 503, short revalidate window (2 s) elapsed, warm `/articles` | 200 | Full content (same bytes) | Background refresh failed; server log: `Error revalidating the page in the background`. |
| Empty state (backend answers, zero items) | not measured | | The fixture always has items. |

What the docs say about status codes: `notFound()` returns 404 only before streaming starts. After streaming starts the status is 200 with the not-found UI (`not-found.md`). No equivalent statement exists for runtime errors; a React error boundary (`error.tsx`) renders the fallback inside a 200 response, and that is why the boundaries were removed (see the error commit).

## What happens when background revalidation fails

Docs (`cacheLife.md`, `revalidateTag.md`): the server serves the cached version immediately and regenerates in the background. The docs do not specify the error path for a `use cache` refresh. Measured instead: after the revalidate window, with the backend returning 503, the cached page was still served in full, and Next logged `Error revalidating the page in the background`. The failed refresh does not replace the cached entry.

## Studio and media write → tag map

`frontend/lib/public-revalidation.ts`, `tagsForWrite(path)`. Every successful write calls `revalidateTag(tag, { expire: 0 })` for its tags. Only fixed tags are used; no request content reaches the call.

| Backend write path | Tags expired |
|---|---|
| `profiles/*` (incl. `profiles/<pk>/settings`, `publish-together`), `social-links/*`, `media/*` (uploads, metadata, visibility, deletes) | `public:all` |
| `identity/*` | `public:identity`, `public:discovery` |
| `career/*` | `public:career` |
| `portfolio/*` | `public:portfolio`, `public:discovery` |
| `writing/*` (articles, categories, tags, actions) | `public:articles`, `public:discovery` |
| `gallery/*` | `public:gallery`, `public:discovery` |
| `professional/*` | `public:professional` |
| `editorial/*` | `public:editorial` |
| `privacy/*` | `public:site` |
| `contact/*`, `audit/*`, `analytics/*`, `overview/*` | none (owner-only data) |
| anything else | `public:all` (safe default) |

Media writes go through `mediaProxy`, which now revalidates too; before this phase they did not. A `revalidateTag` in a Route Handler cannot use `updateTag` (Server Actions only), so `{ expire: 0 }` is used as the docs describe. The next request for an affected entry waits for a revalidation; during an outage that request fails (unsure item 5).

## Tests

| Suite | Before | After | Notes |
|---|---|---|---|
| Backend (`manage.py test`) | 171 OK | 171 OK | No backend change in this phase. |
| Unit (vitest) | 17 | 35 | `public-fetch.test.ts` (new, 15): classification by status, timeout, network error, invalid body, PDF path, `requirePublic`. `public-revalidation.test.ts` 3 → 6: tag map, fixed tags only, failure reporting. |
| e2e (Playwright, production build) | 10 | 15 | `public-cache.spec.ts` (new, 5): publish shows and archive removes on the next request; cached listings served during outage; known detail served during outage; unknown slug has no content and is noindex; a private photo disappears from the cached gallery and returns when public. The fixture gained an outage switch (`POST /__fixture/outage`, modes `off`, `503`, `reset`), private photos hidden, and backend-shape fixes. |

Other checks: `npm run lint` 0 warnings; `npm run typecheck` clean; `npm run build` passes with the backend up and with it down; e2e build with `E2E_UNOPTIMIZED_IMAGES=1` passes. The image optimiser 404 log lines from Phase 3 are gone (0 in the final run).

## Unsure items and deviations

1. **404 for unknown slugs is not achieved on dynamic detail routes.** A `notFound()` on a dynamic segment streams, so the response is 200 with `noindex`. Tried and reverted: a `connection()` in the page, a `connection()` in the public layout (still 200), and per-segment layouts doing the existence check (still 200). The only route with a real 404 is a route that does not exist. Owner decision needed if a true 404 matters for crawlers. Options: a proxy-level check (costs a backend call per request without caching), or accepting the `noindex` 200.
2. **Dynamic pages cannot return 5xx for an outage once streaming has started.** Verified for `/articles`, `/gallery` and `/writing` (uncached, fresh process): 200 with a blank body and `noindex`. The error UI (`global-error.tsx`) renders only client-side. Cached copies are served correctly (verified). The cold-process case is a real residual risk for crawlers: a `noindex` 200 can cause de-indexing of a URL that was already indexed.
3. **Open defect: stall.** Known detail pages for gallery and portfolio (prerendered at build) stalled for 8 s to over 60 s during a 503 outage, in a fresh process; the article detail answered at once. I did not isolate the cause. The stall is the worst outcome for a crawler (it times out rather than failing fast). Needs investigation before deploy.
4. **Unknown slug under outage: 404 in one run, 200 in another.** Same URL, not explained. The 404 run followed an earlier run with the backend up on the same server process, so a cached "not found" entry may be involved. Not verified.
5. **Revalidate after a write during an outage.** `expire: 0` means the first request after a Studio write waits for the revalidation. If the backend is down at that moment, that request fails. Not tested.
6. **Empty state not measured.** Requirement "zero items → 200 empty state" is covered only by reading the code, not by a test.
7. **Build-time placeholder.** When no published items exist or the backend is down, `generateStaticParams` returns `.placeholder`, and that path is prerendered as a static not-found page. It is not linked anywhere.
8. **Error boundaries removed for Studio too.** `app/error.tsx` covered the admin area; it is gone, so Studio client errors now go to `global-error.tsx`. Not browser-tested.
9. **Memory growth.** Each distinct writing-search or article-list query string creates an in-memory cache entry (query length is capped at 150). Consider `cacheMaxMemorySize`.
10. **Sitemap index now depends on discovery.** `/sitemap.xml` returns 503 when discovery is unavailable, so it never advertises a child that would 503. Earlier it was static.
11. **Kept dynamic on purpose:** `/search`, `/api/search`, `/robots.txt`, `/api/site-settings/[slug]` (raw passthrough with `no-store`; no caller found in the repo). `/api/resume/[slug]` keeps `private, no-store` on the response; its PDF is cached server-side.
12. **Pre-existing, not changed:** `mediaProxy` sends admin media writes to `PUBLIC_BACKEND_URL` (falls back to `BACKEND_URL`), while Studio writes use `BACKEND_URL`. If the two differ, media admin traffic goes to the public origin. Out of scope; flagged for the owner.
13. **Missing `SITE_PROFILE_SLUG` throws** (at build and request time). Chosen so misconfiguration fails loudly rather than rendering an empty site.
14. **Deferral relies on `NEXT_PHASE`.** Next sets `phase-production-build` for the build process; the build with the backend down was verified, but only with this Next version.

## Owner steps before deploy

1. Decide on unsure item 1 (true 404 for unknown slugs). Until then, unknown slugs answer 200 with `noindex`.
2. Investigate unsure item 3 (stall on prerendered gallery and portfolio pages during an outage).
3. Set `PUBLIC_UPSTREAM_TIMEOUT_MS` if the production backend needs longer than 10 s to wake.
4. No database change in this phase.

## Commits

| Commit | Summary |
|---|---|
| `261fb4b` | Shared public fetch (ok / notFound / throws), public cache tags and `public` profile, 10 s timeout, unit tests for the helper |
| `195aa07` | Cached public reads, soft-200 fallbacks replaced, build-time deferral, `generateStaticParams` for known detail pages, discovery routes 503 with `Retry-After`, resume PDF cached |
| `6904506` | Error boundaries removed (`global-error.tsx` only), public "temporarily unavailable" copy |
| `4fdc582` | Tag revalidation after Studio and media writes (`expire: 0`), per-resource map, unit tests |
| `b7f9953` | e2e fixture outage switch and backend-shape fixes, private photos hidden, `public-cache.spec.ts` |
