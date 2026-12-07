# Phase 8a: SEO metadata, social images, icons, feeds, robots, verification, API noindex

Branch: `restructure/phase-8a-seo-metadata` (from `restructure/phase-7c-brand-finish`). Not pushed, not deployed.

**Status: partly complete.** The crawl-access, API-noindex, root metadata, feed, verification, icon, manifest and default social-image items are done and tested. The per-route metadata audit, per-item social images, visible breadcrumbs, article "Updated" dates, sitemap work and the sample images listed in the brief are not done. Details below.

## Done

### Crawl access (robots.txt)
- `frontend/app/robots.ts` is static (no request-time read). It is built from one list, `CRAWLERS`: Googlebot, Google-Extended, Bingbot, DuckDuckBot, YandexBot, Baiduspider, Applebot, Applebot-Extended, GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, CCBot, Meta-ExternalAgent, Amazonbot, Bytespider, cohere-ai, DeepSeekBot.
- Every group allows `/` and disallows `/admin`, `/api/` and `/search` (search results are noindex). The `*` group has the same rules.
- The sitemap line is absolute, from `NEXT_PUBLIC_SITE_URL`; it is omitted when the URL is missing or invalid.
- Preview (`PREVIEW_NOINDEX` or Vercel preview) keeps `Disallow: /` for everyone.
- Unit tests: 5 (`tests/unit/seo/robots.test.ts`).

### API host noindex
- `core/middleware.py` (`RequestIDMiddleware`) sets `X-Robots-Tag: noindex, nofollow` on every `/api/v1/` response, including 404s and JSON.
- Backend tests: 2 (`tests/test_phase8a_backend.py`): public homepage and a missing public path carry the header; a non-API path does not.
- Django's own `/robots.txt` is not part of this site (the frontend serves robots).

### Root metadata
- `app/layout.tsx` `generateMetadata` (cached reads):
  - title template `%s | <display name>`; default `<display name> — <headline>`;
  - description from the owner's identity bio, cut at a word boundary to 160 characters (`clipDescription`), with a fallback of name and headline;
  - `openGraph.siteName` (display name), `locale: en_GB`; `twitter.card: summary_large_image`.
- "Personal website" and "A personal website." are removed.
- Verification from env names only: `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` (as `msvalidate.01`), `YANDEX_VERIFICATION`. Names are listed in `frontend/.env.example`. Documented in `docs/seo-production.md`.

### Feeds in head
- `feedAlternates()` in `lib/seo.ts` adds `application/rss+xml` (`/feed.xml`) and `application/feed+json` (`/feed.json`) on every page through `pageMetadata`, and on the root. Titled "Insights" on pages and "<name> — Insights" on the root.
- Not verified: item links, author, dates and full excerpts in the feeds were not reviewed in this phase.

### Icons and manifest
- `app/icon.tsx` (32×32 PNG), `app/apple-icon.tsx` (180×180 PNG): initials from the published display name on navy with a gold rule (`lib/brand-icon.ts`). Generated from data, so no initials are hard-coded in the repo.
- `app/manifest.ts`: name from the display name, `short_name` = initials, `theme_color #14213D`, `background_color #FAFAF7`, `display: browser`, both icons.
- `app/favicon.ico` is still the old file (not replaced).

### Social preview image (default)
- `app/opengraph-image.tsx` and `app/twitter-image.tsx`: 1200×630 PNG, navy background, display name and headline, gold rule, host name.
- `pageMetadata()` names this image explicitly on every page (`openGraph.images` and `twitter.images`). A page that defined its own `openGraph` object had lost the file-based image before this change.
- Home page title is the absolute site title.

### Tests
- Unit: robots (5). Full unit suite 125 pass.
- E2E `seo-head.spec.ts` (3): home head (title, description length 10–160, canonical, feeds, og:image, Twitter card), about head (canonical, feeds), robots groups and private paths, and the manifest and image content types.
- The API noindex header is proven in Django, not in e2e (the fixture does not emulate API headers).

## Not done

1. **Per-route titles and descriptions.** Only the root, the home page, the about page and the shared `pageMetadata` helper changed. The rest of the public routes keep the titles and descriptions they had. The brief asked for a unique title and a 70–160 character description on every route, built from data. **This has not been audited route by route.**
2. **Per-item social images.** Articles, case studies, topics and albums use the default image, not their covers or generated cards.
3. **Visible breadcrumbs** on detail pages (article, case study, photo, album, topic, tag): not added.
4. **"Updated" date on articles**: not added; the public payload was not changed.
5. **Sitemaps.** `/sitemaps/[name]` is still dynamic (ƒ) because of its `no-store` response. `pages.xml` was not reviewed against the required list. Image entries were not added. `lastmod` already exists on records.
6. **Sample OG images** (default, about, article with no cover, case study with a cover) were not saved to `assets/phase-8a/`.
7. **Feed item content** (links, author, dates, excerpts) was not reviewed.
8. **Canonical on filtered URLs**: not changed.
9. **Build with the backend down** (`SKIP_BACKEND_WAIT=1`): not run in this phase.
10. **Axe and Lighthouse**: not re-run in this phase (the 7c listing still stands for the page content; the metadata changes do not affect the body markup).

## Checks

| Check | Result |
| --- | --- |
| Backend suite (`manage.py test tests`, disposable local PostgreSQL) | 230 run, OK |
| `manage.py check` | no issues |
| `makemigrations --check --dry-run` | no changes |
| Lint (`eslint .`) | 0 warnings |
| Typecheck | clean |
| Unit (vitest) | 125 pass |
| `gen:api:check` | up to date |
| E2E (Playwright, production build, fresh fixture) | 139 pass, 0 failed (10 capture and report specs skipped) |
| Build route table | all public pages still static or partly prerendered; `/sitemaps/[name]`, `/robots.txt` and the new `/manifest` / icon / image routes are generated (see below) |

## Build route table (this build)

The new routes `/icon`, `/apple-icon`, `/opengraph-image`, `/twitter-image` and `/manifest.webmanifest` are generated and cached by their file conventions. `/robots.txt` is static. `/sitemaps/[name]` is still dynamic (ƒ). No public page changed from static (○) or partly prerendered (◐) to dynamic.

## Commits

- `a626385` robots, API noindex, and crawl tests
- `d09dc43` root metadata, verification names, `.env.example`, `docs/seo-production.md`, robots test
- feed alternates commit
- icons, manifest and default social image
- head and robots e2e tests (two commits)
- default social image on every page; home title absolute (`e1cd9a9`)
- check fixes in tests

## Unsure items

1. The per-route title and description audit is the largest gap; the brief's 70–160 character rule is not verified on most routes.
2. The default social image uses the display name and headline; no per-item images exist yet.
3. The sitemap is still dynamic, and its image and lastmod coverage is unverified.
4. The favicon file was not replaced; the generated icon is served alongside it.
5. Verification tokens are read from the environment. Their values have not been set anywhere, so the verification tags are not emitted in the built output until the owner sets them.
