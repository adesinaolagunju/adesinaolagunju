# Phase 8b: structured data (JSON-LD), llms.txt, IndexNow, SEO audit, env guard

Branch: `restructure/phase-8b-structured-data` (from `restructure/phase-8a-seo-metadata`). Not pushed, not deployed.

**Status: complete against the brief.** The one item that is only partly proven is IndexNow delivery to a real engine (no network here; see Unsure).

## Step 0: env guard

- `frontend/tests/e2e/fixture-env.mjs` holds every backend-related variable as an explicit fixture value (`BACKEND_URL`, `PUBLIC_BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `INTERNAL_AUTH_SECRET`, `CLOUDINARY_CLOUD_NAME`, and empty `GOOGLE_/BING_/YANDEX_` verification, `INDEXNOW_KEY`, `PREVIEW_NOINDEX`). An explicit process variable overrides `.env.local`, so a developer's deployed API is never read.
- `frontend/tests/e2e/backend-guard.mjs`: `assertLocalBackends(env)` refuses any backend host other than `localhost`, `127.0.0.1` or `::1` and names the variable. Used by `playwright.config.ts`, `tests/e2e/global-setup.ts` and `npm run build:e2e` (`scripts/e2e-build.mjs`, which also waits for the fixture unless `SKIP_BACKEND_WAIT=1`).
- Unit tests: `tests/unit/e2e/backend-guard.test.ts` (5 tests).
- Backend API root: `GET /` returns `{"status": "ok"}`. The personal-name text is removed; `tests/test_api.py` updated.

## Step 1: JSON-LD

One pure module, `frontend/lib/structured-data.ts`, with one builder per type. A node whose required data is missing is returned as null and not rendered. Empty strings, arrays and objects and null values are removed from every node. Every URL is absolute http(s). Stable ids: `<origin>/#website` and `<origin>/about#person`.

Per route:

| Route | JSON-LD types | Source of every property |
| --- | --- | --- |
| every page (root layout) | WebSite (`@id` `<origin>/#website`, name, url, `inLanguage` en-GB, publisher Person @id, SearchAction `<origin>/search?q={search_term_string}`) | root identity (display name), site origin |
| `/about` | ProfilePage (mainEntity Person, `dateModified` = latest site change, isPartOf WebSite) | structured identity: name, headline (jobTitle), bio, portrait (image), same_as (sameAs), skills and article-index topics (knowsAbout, max 30, deduplicated), education (alumniOf), **verified** credentials with verification URL (hasCredential), current non-confidential roles (worksFor), location only if shown (homeLocation), contact email only if shown |
| `/insights/[slug]` | BlogPosting (headline ≤110, description, image = cover crop or card, datePublished, dateModified = updated_at, author and publisher = owner Person @id, articleSection = topic, keywords = tags, wordCount from plain text, inLanguage, isPartOf) + BreadcrumbList | reading article |
| `/work/[slug]` | CreativeWork (name, description, url, image, dateCreated from the owner's start date at its precision, keywords = technologies, creator = Person @id, sameAs = live site only when the link kind is `demo`) + BreadcrumbList | case study |
| `/work`, `/insights`, `/topics/[slug]`, `/gallery`, `/gallery/albums/[slug]` | CollectionPage (name, description, url, isPartOf, mainEntity ItemList ≤100) | list data |
| `/topics/[slug]`, `/gallery/albums/[slug]`, `/tags/[slug]` | BreadcrumbList (matches the visible breadcrumbs) | list data |
| `/services` | Service per published service (`@id` and url `<origin>/services#<slug>`, serviceType = category, provider = owner Person). No price, no areaServed | editorial services |
| `/initiatives` | Organization per initiative with name and description (founder = Person); Course per programme with name and description (provider = its initiative's Organization, only when that Organization exists on the page); Event per speaking entry with a date and a location (performer = Person); VideoObject per media item with a valid YouTube id and an upload date (thumbnail and embed on youtube-nocookie) | professional lists |
| `/gallery/[slug]` | ImageObject (contentUrl, name, caption, creator Person, creditText = credit or owner name, copyrightNotice `© <photo year> <owner>` only when the year and owner name exist) + BreadcrumbList | gallery photo |
| `/experience` | WebPage (about = Person @id, isPartOf WebSite) | owner name |

Changes in the backend that the structured data depends on (`backend/core/seo_views.py`, `professional_views.py`, tests in `tests/test_phase8b_backend.py`):
- structured identity lists only **verified** credentials, each with `url` (the verification URL);
- `location` is returned only when `show_location` is on;
- each programme returns its published `initiative` (slug and title).

Removed: the audit §7.5 mapping of case studies to WebSite/SoftwareApplication, the home page's own WebSite block (now from the root layout), and the old `personSchema`.

Example blocks (from the fixture build, `assets/phase-8b/`):

Person (inside ProfilePage on `/about`; the fixture has no portrait, social links, education or shown location, so those properties are absent):

```json
{
 "@context": "https://schema.org",
 "@type": "ProfilePage",
 "@id": "http://127.0.0.1:14200/about",
 "url": "http://127.0.0.1:14200/about",
 "mainEntity": {
  "@type": "Person",
  "@id": "http://127.0.0.1:14200/about#person",
  "name": "Fixture author",
  "url": "http://127.0.0.1:14200/about",
  "description": "Fixture biography.",
  "jobTitle": "Fixture headline",
  "knowsAbout": [
   "Essays"
  ]
 },
 "dateModified": "2026-01-01T00:00:00Z",
 "isPartOf": {
  "@id": "http://127.0.0.1:14200/#website"
 },
 "inLanguage": "en-GB"
}
```

BlogPosting on `/insights/fixture-article`:

```json
{
 "@context": "https://schema.org",
 "@type": "BlogPosting",
 "@id": "http://127.0.0.1:14200/insights/fixture-article",
 "url": "http://127.0.0.1:14200/insights/fixture-article",
 "headline": "Fixture article",
 "description": "Fixture excerpt.",
 "image": {
  "@type": "ImageObject",
  "url": "http://127.0.0.1:14200/og/insights/fixture-article",
  "width": 1200,
  "height": 630
 },
 "datePublished": "2020-01-01T00:00:00Z",
 "author": {
  "@type": "Person",
  "@id": "http://127.0.0.1:14200/about#person",
  "name": "Fixture author",
  "url": "http://127.0.0.1:14200/about"
 },
 "publisher": {
  "@id": "http://127.0.0.1:14200/about#person"
 },
 "mainEntityOfPage": "http://127.0.0.1:14200/insights/fixture-article",
 "articleSection": "Essays",
 "keywords": [
  "Fixture"
 ],
 "wordCount": 2,
 "inLanguage": "en-GB",
 "isPartOf": {
  "@id": "http://127.0.0.1:14200/#website"
 }
}
```

CreativeWork on `/work/fixture-project` (fixture case study has no cover, so `image` is the generated card):

```json
{
 "@context": "https://schema.org",
 "@type": "CreativeWork",
 "@id": "http://127.0.0.1:14200/work/fixture-project",
 "url": "http://127.0.0.1:14200/work/fixture-project",
 "name": "Fixture project",
 "description": "Fixture project summary.",
 "image": {
  "@type": "ImageObject",
  "url": "http://127.0.0.1:14200/og/work/fixture-project",
  "width": 1200,
  "height": 630
 },
 "dateCreated": "2024",
 "keywords": [
  "Django"
 ],
 "creator": {
  "@id": "http://127.0.0.1:14200/about#person"
 },
 "isPartOf": {
  "@id": "http://127.0.0.1:14200/#website"
 }
}
```

Service on `/services`:

```json
{
 "@context": "https://schema.org",
 "@type": "Service",
 "@id": "http://127.0.0.1:14200/services#fixture-service",
 "url": "http://127.0.0.1:14200/services#fixture-service",
 "name": "Fixture service",
 "description": "Fixture service summary.",
 "serviceType": "Web",
 "provider": {
  "@id": "http://127.0.0.1:14200/about#person"
 }
}
```

## Step 2: llms.txt and llms-full.txt

- `/llms.txt` (llmstxt.org format): `# <name>`, one blockquote (headline and a clipped bio), one paragraph, then H2 sections: **About** (About, Experience, Résumé when enabled), **Work** (every published case study), **Services** (each service, anchor to `/services#slug`), **Insights** (each topic, then the 20 latest articles), **Optional** (Gallery, Initiatives, Contact, RSS feed). Link lines use `- [Title](absolute URL): one-line description`.
- `/llms-full.txt`: same header, then `## <title>` with `URL:` for About (bio, chapters, philosophy, pillars), Experience (current and past non-confidential roles, education, verified credentials with their verification URL), every case study (summary, problem, solution, architecture, outcomes, sections), services (summary, deliverables), and every article's full plain text (newest first). Capped at 1,500,000 UTF-8 bytes: the first block that would exceed the cap stops the list and the file ends with `(truncated)`. The cap is a pure function with 3 unit tests.
- Both use the discovery read, so they return 503 with `Retry-After: 600` when the backend is down and nothing is cached. Both are static (○) in the build.
- Scheduled, draft and private items are excluded by the backend; e2e checks that scheduled and private-cover items are absent from `llms-full.txt`.

Sample, first 40 lines of `/llms.txt` (fixture):

```
# Fixture author

> Fixture headline. Fixture biography.

This site publishes the public work of Fixture author: case studies, articles, services, photographs and initiatives. Drafts, private items and confidential material are never included.

## About

- [About](http://127.0.0.1:14200/about)
- [Experience](http://127.0.0.1:14200/experience)
- [Résumé (PDF)](http://127.0.0.1:14200/resume.pdf)

## Work

- [Fixture project](http://127.0.0.1:14200/work/fixture-project): Fixture project summary.

## Services

- [Fixture service](http://127.0.0.1:14200/services#fixture-service): Fixture service summary.

## Insights

- [Essays](http://127.0.0.1:14200/topics/essays): Fixture category
- [Fixture article](http://127.0.0.1:14200/insights/fixture-article): Fixture excerpt.
- [Private image fixture article](http://127.0.0.1:14200/insights/private-image-fixture-article): Fixture excerpt.

## Optional

- [Gallery](http://127.0.0.1:14200/gallery)
- [Initiatives](http://127.0.0.1:14200/initiatives)
- [Contact](http://127.0.0.1:14200/contact)
- [RSS feed](http://127.0.0.1:14200/feed.xml)
```

## Step 3: IndexNow

- Env: `INDEXNOW_KEY` (8–128 letters, digits or hyphens; names only in `frontend/.env.example`). Unset = off. `/indexnow-key.txt` serves the key as plain text (404 when unset).
- Flow: `lib/studio-proxy.ts` runs the existing post-write hook for every successful non-GET Studio write. If IndexNow is configured, `after()` (next/server) runs after the response: it reads the response payload (for a delete, the item is read before the delete), builds the URLs (`lib/indexnow.ts` `urlsForWrite`: the item, its list, the topic or album, the home page; profile, settings, media and unknown writes send the main pages; contact, audit, analytics and overview send nothing; at most 50) and POSTs `{host, key, keyLocation, urlList}` to `https://api.indexnow.org/indexnow`.
- Gate: only when `NEXT_PUBLIC_SITE_URL` is a production https origin (not localhost, 127.0.0.1 or ::1, no path), the key is valid and the deployment is not a preview (`lib/deployment.ts`, shared with robots.txt). The fixture never sends.
- Logging: one line with the status code (`indexnow_submitted`), or `indexnow_failed` with no details. It never throws.
- Env names documented in `frontend/.env.example` and `docs/seo-production.md`.
- Tests: 11 unit tests with a mocked fetch (key rules, origin and preview gate, URL mapping, the cap, the request body, failure handling).

## Step 4: SEO audit

`npm run seo:audit -- --base <origin> [--out-dir <dir>] [--image-origin <origin>]` reads `/sitemap.xml` and every child sitemap and fetches every URL. Checks: status 200 (one redirect hop is a warning, and the hop must end at 200); exactly one `<h1>`; unique title; description 70–160 characters; exactly one absolute self-canonical that is this page; robots not noindex; `og:image` present and fetchable as an image; `<html lang>`; every `<img>` has `alt`; every JSON-LD block parses; every internal link resolves; no link to `/admin`. Non-HTML entries (the résumé PDF) are checked by status and type. Writes `assets/phase-8b/seo-audit.json` and `seo-audit.md` and exits 1 on any error. Unit tests: 6.

Run against the production build with the fixture (clean build, fresh fixture):

# SEO audit: http://127.0.0.1:14200

Generated 2026-12-07T18:20:39.614Z. 16 sitemap URLs, 16 pages checked, 21 internal links checked.

**Errors: 0** (on 0 page(s)). Warnings: 0.

| URL | Status | Title | Description | Canonical | og:image | Errors |
|---|---|---|---|---|---|---|
| http://127.0.0.1:14200/work | 200 | 21 | 134 | yes | yes | none |
| http://127.0.0.1:14200/about | 200 | 37 | 107 | yes | yes | none |
| http://127.0.0.1:14200/services | 200 | 25 | 124 | yes | yes | none |
| http://127.0.0.1:14200/gallery | 200 | 24 | 84 | yes | yes | none |
| http://127.0.0.1:14200/ | 200 | 33 | 107 | yes | yes | none |
| http://127.0.0.1:14200/insights | 200 | 25 | 125 | yes | yes | none |
| http://127.0.0.1:14200/contact | 200 | 24 | 79 | yes | yes | none |
| http://127.0.0.1:14200/initiatives | 200 | 28 | 87 | yes | yes | none |
| http://127.0.0.1:14200/resume.pdf | 200 | - | - | no | no | none |
| http://127.0.0.1:14200/experience | 200 | 27 | 104 | yes | yes | none |
| http://127.0.0.1:14200/topics/essays | 200 | 23 | 131 | yes | yes | none |
| http://127.0.0.1:14200/gallery/albums/fixture-album | 200 | 30 | 76 | yes | yes | none |
| http://127.0.0.1:14200/gallery/fixture-photograph | 200 | 35 | 75 | yes | yes | none |
| http://127.0.0.1:14200/work/fixture-project | 200 | 32 | 72 | yes | yes | none |
| http://127.0.0.1:14200/insights/private-image-fixture-article | 200 | 46 | 95 | yes | yes | none |
| http://127.0.0.1:14200/insights/fixture-article | 200 | 32 | 81 | yes | yes | none |


Note: the run used `--image-origin https://127.0.0.1:14203` (the fixture image host) because the sandbox cannot reach `res.cloudinary.com`. Real Cloudinary URLs are not fetched by this run.

## Env guard and build route table

Build with the backend up (`npm run build:e2e`, fixture): 84 route entries; public pages unchanged from 8a: `/`, `/about`, `/work`, `/services`, `/insights`, `/gallery`, `/experience`, `/initiatives`, `/contact`, `/privacy`, `/llms.txt`, `/llms-full.txt`, `/robots.txt`, `/sitemap.xml`, `/feed.xml`, `/feed.json`, `/icon`, `/apple-icon`, `/manifest.webmanifest`, `/opengraph-image`, `/twitter-image`, `/indexnow-key.txt` are static (○). `/insights/[slug]`, `/work/[slug]`, `/gallery/[slug]`, `/gallery/albums/[slug]`, `/topics/[slug]`, `/tags/[slug]`, `/search` are partly prerendered (◐). `/sitemaps/[name]` and `/og/[kind]/[slug]` (fixture slugs) are prerendered (●). Nothing public became dynamic. `/favicon.ico` does not appear in the filtered table (it serves 200 under `next start`, as in 8a).

Build with the backend down (explicit fixture variables, `127.0.0.1:9`, `SKIP_BACKEND_WAIT=1`): passes, 78 route entries.

## Verification

| Check | Result |
| --- | --- |
| Backend `manage.py test tests` (disposable local PostgreSQL) | 236 run, OK |
| `manage.py check` | no issues |
| `manage.py makemigrations --check --dry-run` | no changes |
| Lint (`npm run lint`) | exit 0, no errors |
| Typecheck | clean |
| Unit (vitest) | 176 passed (includes 23 structured-data, 11 IndexNow, 5 env guard, 3 llms cap, 6 audit) |
| `gen:api:check` | up to date |
| Build, backend up (`build:e2e`) | passes |
| Build, backend down | passes |
| Playwright, full, fresh fixture, production build | 156 passed, 0 failed, 10 skipped (capture and report specs skipped by design) |
| Axe report | 3 passed, 0 findings |
| `npm run seo:audit` (clean build, fixture) | 16 pages, 0 errors, 0 warnings |

## Found during this phase

- Two earlier backend-down builds read the developer's `.env.local` (a deployed API), which is what the env guard prevents.
- The e2e run's first attempt had 81 failures: a `next start` left running on port 14200 from an earlier run was reused, and the rebuild deleted its `.next` directory under it. Fixed in the verification script (stop all three ports before building). Not a product fault; the rerun passed.
- The first audit run listed stale items: Next keeps `use cache` entries on disk, so a fixture restart without a rebuild served discovery and sitemap data from the previous e2e state (those URLs 404'd or were noindex). The clean run (fresh fixture, build, then audit) has 0 errors. Phase 9 must audit a fresh build of the preview.
- The audit's first run flagged the résumé PDF as a bad HTML page; fixed (non-HTML entries are checked by type).
- `scripts/seo-audit.d.mts` is loosely typed (lint exemption for the test helpers).

## Unsure

1. **IndexNow delivery is not proven against a real engine.** The request shape, key file and gating are unit-tested with a mocked fetch. The `after()` hook runs only on the Studio path in production, so it is not exercised by e2e (the fixture never sends).
2. **Cloudinary images are not seen.** The cover crop (`c_fill,g_auto,w_1200,h_630,f_jpg`) is a string-tested URL. The audit's `og:image` check for gallery photos used the fixture image host.
3. **JSON-LD properties with no fixture data are only unit-tested**: Event, VideoObject, Course, Organization, Person `sameAs`, `alumniOf`, `hasCredential`, `worksFor`, `homeLocation`, `email`, the case study `sameAs`, and ImageObject `copyrightNotice`. The e2e checks that any block that is present parses and that its references resolve, but not that every type appears.
4. **Course provider** is omitted unless the programme's initiative has a name and a description on the same page.
5. **CreativeWork `about`** was not added. The brief asked for `about` = summary, which is not a valid `Thing`; the summary is the `description`.
6. **CollectionPage descriptions** are built from list data (titles, names), not from the page's meta description.
7. **`knowsAbout` includes article topics** (what the owner writes about) as well as skills; a judgment call.
8. **copyrightNotice** uses the photo's year, not the current year (stable across static builds). Photos without a year get no notice.
9. **llms-full.txt size** is capped at 1.5 MB by a unit-tested function; the real article volume is unknown. The build fetches every article's plain text, so build time grows with the archive.
10. **`/favicon.ico`** is not in the filtered build table (see Verification).
11. **Lighthouse** was not rerun for the JSON-LD and llms changes (axe passes).
12. **The API root** text change is done (Step 0), but the Django API still has no `/robots.txt` change in this phase (8a's `Disallow: /` stands).

## Commits

Earlier in 8b: `0065115` env guard · `b1189e6` backend API root · `d470477` structured payloads (verified credentials, location, programme initiative) · `92f8e6a` structured-data builders and tests · `bf15825` JSON-LD on every route · `c515fa8` JSON-LD e2e · `439955e` llms.txt and llms-full.txt · `4d5be85` llms e2e · `ed3f73e` IndexNow · `a212da0` SEO audit · `7a95459` redirect warning, env example, docs · `69849d6` audit fixes (PDF, image origin) · `ab8b3c1` lint exemption · this report.
