# Phase 4b: cache fixes (shared cache, outage stall, media origin, admin boundary)

Branch: `restructure/phase-4b-cache-fixes` (from Phase 4, `88d27a9`). Not pushed, not deployed.

## Step 1: shared runtime cache (`'use cache: remote'`)

All 17 cached public reads changed from `'use cache'` to `'use cache: remote'`, with the same `cacheTag` and `cacheLife` calls and the same build-time deferral: `lib/discovery.ts`, `lib/seo.ts`, and `lib/public-{articles,career,editorial,gallery,home,identity,portfolio,privacy,professional,site,writing}.ts`. Nothing else used the `public` profile.

Docs consulted (`frontend/node_modules/next/dist/docs/01-app/`, the shipped version 16.4.6):

- `03-api-reference/01-directives/use-cache-remote.md`: "remote caching … shared across all server instances"; "In serverless environments, each instance has its own ephemeral memory with low cache hit rates". "Remote cache entries do not persist across deploys" (section "Persistence across deploys").
- `03-api-reference/05-config/01-next-config-js/cacheHandlers.md`, section "Handler types": "If you don't configure `cacheHandlers`, Next.js uses an in-memory LRU (Least Recently Used) cache for both `default` and `remote`." No `cacheHandlers` config was added.
- `03-api-reference/04-functions/revalidateTag.md`: `revalidateTag(tag, { expire: 0 })` is valid, and "Tags must first be assigned to cached data … using `cacheTag` inside cached functions or components with the `'use cache'` directive". Tags are handler-agnostic: `cacheHandlers.md` describes invalidation as tag-driven for each handler kind, so expiring a tag applies to `remote` entries too. The docs do not name an exception for `remote`.
- `03-api-reference/01-directives/use-cache.md` (section "Runtime caching considerations"): "Hosting providers can replace the default cache handler". Vercel supplies the remote handler; this repo does not configure one.
- `cacheLife.md`: the `public` profile is unchanged (`stale` 300, `revalidate` 900, `expire` 30 days).

Local consequence: without a configured handler, `remote` falls back to the same in-memory LRU, so the local tests still exercise the same invalidation and stale paths. They do not prove the Vercel handler.

Trade-off measured: the production build now marks public pages as dynamic (`ƒ`) in the route table, including `/`, `/about`, `/profile`, `/contact`, `/privacy`, `/knowledge`, `/writing`, `/feed.xml`, `/llms.txt` and `/sitemap.xml` (previously `○`). Build-time copies no longer survive an outage in a fresh process (see the table in Step 3). This follows the docs (`use-cache-remote.md`: "Remote caching provides the most value when content is deferred to request time").

## Step 2: outage stall (Phase 4 unsure item 3)

### Reproduction and evidence

Setup: `next build && next start` (`E2E_UNOPTIMIZED_IMAGES=1`), fresh process, fixture backend in 503 mode. The stall reproduced on any `◐` (partially prerendered) detail route whose metadata read the backend: `/articles/[slug]`, `/gallery/[slug]`, `/portfolio/[slug]`. Category, tag, list and search pages (no backend read in metadata) answered in under 0.2 s.

Experiments (each a separate build, one change at a time):

| # | Change | `/articles/no-such-article-xyz` (503) | Result |
|---|---|---|---|
| 0 | Phase 4 tree | 20 s, no response | Stall |
| 1 | `try/catch` in the page body around the read | 20 s, body rendered, response still open | Not the page body's throw |
| 2 | `await connection()` at the top of the page | 20 s | Not the partial-prerender resume |
| 3 | `try/catch` around the read inside `generateMetadata` | 20 s | A caught error still stalls |
| 4 | `await connection()` at the top of `generateMetadata` | 15 s | Not request-time rendering |
| 5 | No backend read in `generateMetadata` (static title) | 0.08 s (known article 0.75 s) | **Metadata is the trigger** |
| 6 | Plain uncached `fetch` in `generateMetadata`, errors caught | 0.08 s (known 0.24 s) | Works, but one extra backend request per render |
| 7 | Cached metadata read that never throws (final) | 0.06 s (known 0.25 s) | Works, cached |

### Root cause

A cached read whose fill rejects while `generateMetadata` of a partially prerendered `[slug]` route is still running leaves the response open. Catching the rejection inside metadata (experiment 3) does not help, because the rejected fill is what hangs. Page-body reads of the same data never stalled.

### Fix

- `lib/public-articles.ts`, `lib/public-gallery.ts`, `lib/public-portfolio.ts`: `getReadingArticleMetadata`, `getGalleryPhotoMetadata`, `getPublicProjectMetadata`. Each is `'use cache: remote'`, never throws, and returns `{ ok: false, unavailable: true }` with `cacheLife({ stale: 0, revalidate: 0, expire: 1 })` for a failure, so the failure is not stored. The metadata output for a healthy backend is unchanged. Only the outage fallback changed: title only, no `robots`.
- The page bodies keep their own cached read (`getReadingArticle` etc.), so stale-on-error still applies to page content.
- `readPublicOrUnavailable` (`lib/public-fetch.ts`) returns `{ ok: false, unavailable: true }` for any failed read and logs `public_read_unavailable` with no request details. Production hands cache-fill failures to the render as sanitised `Error`s, so a class check (`UpstreamUnavailableError`) did not match at runtime. Found while testing the layout (the root `global-error` document was served instead of the outage copy).

Every backend call still has a timeout: `publicAbortSignal()` (`AbortSignal.timeout`, default 10 s, `PUBLIC_UPSTREAM_TIMEOUT_MS`).

### Result

Fresh process, backend 503: every public page responds in 0.02–0.25 s (table in Step 3). The e2e spec `public-failures.spec.ts` asserts each of `/`, `/about`, a known article, a known photo and a known case study finishes within 15 s and shows its content or the outage copy.

## Step 3: not-found and empty states (Phase 4 unsure items 1, 4, 6)

### Visible copy

- Not-found: `components/public/public-states.tsx` `PublicNotFound`: heading "This page could not be found.", links to Home and the parent section (`/articles`, `/gallery`, `/portfolio`, `/`). Rendered in the response, so the body is never blank. Unknown slugs keep HTTP 200 with `robots: noindex` (accepted by the owner).
- Outage: `PublicUnavailable`: "This page is temporarily unavailable." with "Please try again in a moment." and a Home link. No `noindex` on this path.
- The root layout renders the outage copy without the page when the site cannot be read.
- Studio: `app/(admin)/admin/error.tsx` (client boundary, admin subtree only). Public routes have no error boundary.

### 404 vs 200 under outage (item 4)

Phase 4 measured `/articles/no-such-article-xyz` as 404 in one run and 200 in another. The 404 run followed a backend-up run on the same server process, so a `notFound` result from that earlier run was probably still in the cache and was served during the outage. That is cache behaviour for a real answer, not a failure being stored. I did not repeat that exact sequence. With the current tree, every unknown slug is 200 with the not-found copy, fresh or warm.

A backend failure is never stored as "not found": `tests/unit/public-cache-failures.test.ts` asserts that a 503, 500, 502, 429 or network failure throws or returns an unavailable marker with the no-storage lifetime, and that `cacheLife("public")` (the stored lifetime) is reached only for a real 200 or 404. It also covers the build deferral.

### Empty state (item 6)

Fixture: `POST /__fixture/empty` with `{enabled}` empties the public article and gallery lists. `public-failures.spec.ts`: with nothing published, `/articles` shows "No public articles match these filters." and `/gallery` shows "No published images match these filters.", both HTTP 200. A photo-visibility write expires the cached lists, so the check reads fresh data.

## Step 4: admin media origin (item 12)

`lib/media-proxy.ts` sent the internal secret to `PUBLIC_BACKEND_URL`. It now uses `process.env.BACKEND_URL` (default `http://localhost:8001`), read per request, exactly like `studioProxy`. The media visibility BFF route, uploads, edits and deletes all go through `mediaProxy`, so all of them are covered.

Unit test `tests/unit/media-proxy.test.ts` sets `BACKEND_URL` and `PUBLIC_BACKEND_URL` to different hosts and asserts: the request goes to `BACKEND_URL` only; `X-Internal-Auth` carries `INTERNAL_AUTH_SECRET`; `Authorization` carries the admin token; `redirect: "error"`; no fetch happens without an admin session.

### Every place that sends `X-Internal-Auth`

| File:line | Secret env var | Base URL |
|---|---|---|
| `lib/studio-proxy.ts:18` | `INTERNAL_AUTH_SECRET` | `BACKEND_URL` |
| `lib/media-proxy.ts:14` | `INTERNAL_AUTH_SECRET` | `BACKEND_URL` (fixed in this phase; was `PUBLIC_BACKEND_URL`) |
| `lib/admin-auth.ts:59` | `INTERNAL_AUTH_SECRET` | `BACKEND_URL` |
| `app/(admin)/admin/preview/[id]/page.tsx:34` | `INTERNAL_AUTH_SECRET` | `BACKEND_URL` (line 33) |
| `app/api/analytics/route.ts:56` | `ANALYTICS_INGEST_SECRET` | `BACKEND_URL` (line 52) |

Public reads (`lib/public-fetch.ts`, `lib/upstream-timeout.ts`) use `PUBLIC_BACKEND_URL` and send no secret or credential header.

## Measured status codes and timing (`next start`, e2e build, fixture backend)

`curl` against a fresh process unless stated. Time = `%{time_total}`.

| Case | Status | Time | Body | Headers |
|---|---|---|---|---|
| A. Backend up: `/`, `/about` | 200 | 0.04–0.05 s | Full content | |
| A. Backend up: known article, photo, case study | 200 | 0.03–0.17 s | Full content | |
| A. Backend up: unknown article, photo, case study | 200 | 0.03–0.04 s | "This page could not be found." + Home and parent links | `noindex` |
| A. Backend up: `/nope-nothing` | 404 | 0.02 s | Not-found page | `noindex` |
| A. Backend up: `/sitemaps/pages.xml` | 200 | 0.06 s | Sitemap | |
| B. Backend 503, fresh: `/`, `/about`, known article, photo, case study, unknown article | 200 | 0.04–0.14 s | "This page is temporarily unavailable." | no `noindex` |
| B. Backend 503, fresh: `/articles`, `/gallery`, `/writing` | 200 | 0.04–0.06 s | Listing shell + outage copy | |
| B. Backend 503, fresh: `/sitemaps/pages.xml`, `/feed.xml`, `/llms.txt` | **503** | 0.01–0.06 s | "Discovery unavailable" | `Retry-After: 600` |
| C. Warm, then backend 503: known article, photo, case study, `/articles`, `/gallery` | 200 | 0.02–0.04 s | Full content, same bytes as healthy | |
| D. Warm, then backend network reset: `/articles`, known photo | 200 | 0.02 s | Full content | |
| E. Fresh, backend network reset: known article, `/gallery` | 200 | 0.05–0.15 s | "This page is temporarily unavailable." | no `noindex` |
| E. Fresh, backend network reset: `/sitemaps/pages.xml` | **503** | 0.06 s | "Discovery unavailable" | `Retry-After: 600` |
| Backend 503, warm, short revalidate window (2 s) elapsed | 200 | 0.02 s | Same bytes as warm copy | |
| Empty state (backend up, nothing published) | 200 | | "No public articles match these filters." / "No published images match these filters." | |

Previous Phase 4 table had two stalls (8–60 s) for gallery and portfolio detail; both are now 0.02–0.15 s.

## Stale-on-error check

`PUBLIC_CACHE_REVALIDATE_SECONDS=2` build, warm `/articles` and `/gallery`, wait 3 s, backend 503: both return the warm copy byte-for-byte (32,873 and 36,611 bytes), with no outage copy. The server log did not show `Error revalidating the page in the background` this time (it did in Phase 4), so the background refresh attempt is inferred, not observed.

## Verify (clean state: `rm -rf frontend/.next`)

- Backend suite: 171 tests, OK.
- `npm run lint`: 0 warnings (ESLint now ignores `playwright-report/**` and `test-results/**`, which contained generated bundles and produced 2,955 false problems).
- `npm run typecheck`: clean.
- `npm run test:unit`: 48 tests, all passing.
- `npm run build`: passes with the backend down (fixture stopped). The e2e build (`E2E_UNOPTIMIZED_IMAGES=1`) passes with the backend up.
- Playwright (`next start` against the e2e build): 19/19 passing.

## Test counts

| Suite | Phase 4 | Phase 4b | Notes |
|---|---|---|---|
| Backend | 171 | 171 | Unchanged. |
| Unit | 35 | 48 | `media-proxy.test.ts` (3), `public-cache-failures.test.ts` (5), `public-fetch.test.ts` +2 (`readPublicOrUnavailable`). |
| e2e | 15 | 19 | `public-failures.spec.ts` (3: 15 s budget, unknown items and visible copy, empty lists); `public-cache.spec.ts` +1 (uncached page shows outage copy); known-detail test changed from prerendered expectation to warm-then-outage. |

## Unsure items

1. **Vercel remote handler not verified.** Local tests use Next's in-memory fallback. I did not run the production remote handler. Expiry on `revalidateTag` for `remote` entries is what the docs describe, but unverified in production.
2. **Remote entries do not survive a deploy** (`use-cache-remote.md`). After a deploy, while the backend is down, public pages show the outage copy until the backend answers.
3. **Build-time copies are gone** for public pages (they are dynamic now). The previous "served from the static copy" behaviour no longer exists.
4. **Metadata fallback during outage**: article, photo and case-study titles fall back to a generic title with no `robots`. Healthy metadata is unchanged.
5. **Extra cache entries**: metadata and page each cache the same item, so a cold item costs two backend requests (both cached for 15 min).
6. **Every failed public read shows the outage copy**, not only backend outages. A code bug in a read therefore looks like an outage to visitors; it is logged as `public_read_unavailable`.
7. **Unknown slugs stay 200 with `noindex`**, as accepted. The visible copy is present.
8. **Stale-on-error background failure not re-observed** in the log (see the check above).
9. **Phase 4 "unsure" items still open**: unbounded in-memory entries for arbitrary search and list queries (`cacheMaxMemorySize` not set); `/api/site-settings/[slug]` remains `no-store` with no caller.
10. **Stall root cause is specific to this Next version**: the fix (never reject a cache fill inside `generateMetadata`) was verified on 16.4.6 only.

## Commits

| Commit | Summary |
|---|---|
| `19ab2da` | Admin media writes use `BACKEND_URL`; unit test pins URL and secret (Step 4) |
| `1f93c66` | Studio error boundary, admin subtree only (Step 5) |
| `d840247` | `'use cache: remote'` for public reads; never-throwing metadata reads; `readPublicOrUnavailable`; cache-failure unit tests; `generateStaticParams` helpers removed (Steps 1, 2, 3) |
| `0dc84fa` | Visible outage and not-found copy in the response; detail routes render on request (Steps 2, 3) |
| `49b9b0d` | e2e outage and empty-state fixture and specs; lint ignores Playwright output (Step 2, 3 tests) |
