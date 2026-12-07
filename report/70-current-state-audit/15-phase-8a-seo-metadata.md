# Phase 8a: SEO metadata, social images, icons, feeds, sitemaps, robots, API noindex

Branch: `restructure/phase-8a-seo-metadata` (from `restructure/phase-7c-brand-finish`). Not pushed, not deployed.

**Status: complete against the brief, with the exceptions listed under "Unsure" and "Not verified".** Everything below was run on the final code (build with the backend up and with it down, full Playwright suite on a fresh fixture, axe, backend suite, unit, lint, generated types).

## Route metadata (final build, fixture site)

Title is the page title with the root template (`%s | <display name>`). Description length is in characters; every public route is 70–160. Canonical is one absolute URL per page. `og:image` is the item's cover (Cloudinary 1200×630 JPEG crop) when it has one, else a generated card at `/og/<kind>/<slug>`, else the default `/opengraph-image`.

| Route | Title | Description length | Canonical | og:image | og:type | Breadcrumb | Robots |
|---|---|---|---|---|---|---|---|
| / | Fixture author — Fixture headline | 107 | http://127.0.0.1:14200 | /opengraph-image | website | no | index |
| /about | About Fixture author \| Fixture author | 107 | http://127.0.0.1:14200/about | /opengraph-image | profile | no | index |
| /work | Work \| Fixture author | 134 | http://127.0.0.1:14200/work | /opengraph-image | website | no | index |
| /work/fixture-project | Fixture project \| Fixture author | 72 | http://127.0.0.1:14200/work/fixture-project | /og/work/fixture-project | website | yes | index |
| /services | Services \| Fixture author | 124 | http://127.0.0.1:14200/services | /opengraph-image | website | no | index |
| /insights | Insights \| Fixture author | 125 | http://127.0.0.1:14200/insights | /opengraph-image | website | no | index |
| /insights/fixture-article | Fixture article \| Fixture author | 81 | http://127.0.0.1:14200/insights/fixture-article | /og/insights/fixture-article | article | yes | index |
| /topics/essays | Essays \| Fixture author | 131 | http://127.0.0.1:14200/topics/essays | /og/topics/essays | website | yes | index |
| /tags/fixture | Fixture \| Fixture author | 116 | http://127.0.0.1:14200/tags/fixture | /opengraph-image | website | yes | noindex, follow |
| /gallery | Gallery \| Fixture author | 84 | http://127.0.0.1:14200/gallery | /opengraph-image | website | no | index |
| /gallery/fixture-photograph | Fixture photograph \| Fixture author | 75 | http://127.0.0.1:14200/gallery/fixture-photograph | https://res.cloudinary.com/test-cloud/image/upload/personal-brand/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png |  | yes | index |
| /gallery/albums/fixture-album | Fixture album \| Fixture author | 76 | http://127.0.0.1:14200/gallery/albums/fixture-album | /og/albums/fixture-album | website | yes | index |
| /experience | Experience \| Fixture author | 104 | http://127.0.0.1:14200/experience | /opengraph-image | website | no | index |
| /initiatives | Initiatives \| Fixture author | 87 | http://127.0.0.1:14200/initiatives | /opengraph-image | website | no | index |
| /contact | Contact \| Fixture author | 79 | http://127.0.0.1:14200/contact | /opengraph-image | website | no | index |
| /privacy | Privacy \| Fixture author | 105 | http://127.0.0.1:14200/privacy | /opengraph-image?a9c65977b38bdd71 | website | no | index, follow |
| /search?q=test | Search \| Fixture author | 97 | http://127.0.0.1:14200/search | /opengraph-image?a9c65977b38bdd71 | website | no | noindex, nofollow |

Query variants canonicalise to the bare path (`/work/fixture-project?utm=1`, `/insights?page=2`): tested in e2e.

## Per-item social images

- Articles, case studies and albums: their cover when they have one, cropped to 1200×630 by Cloudinary (`c_fill,g_auto,f_jpg`, `cloudinaryCropUrl`). Otherwise a generated card (`app/og/[kind]/[slug]/route.tsx`, `/og/insights|work|albums|topics/<slug>`), with the item's title, kicker and the owner's site name.
- Topics: generated card.
- Articles: `og:type article` with `publishedTime`, `modifiedTime` (only when updated more than a day after publishing), `authors`, `section` (topic) and `tags`.
- `/about`: `og:type profile`.
- Twitter: `summary_large_image` everywhere.
- e2e fetches every `og:image` a page names (home, about, a case study, an article, a topic, an album) and checks 200 `image/png`.

Sample images (`assets/phase-8a/`):

| File | Source URL | Notes |
| --- | --- | --- |
| `og-default.png` | `/opengraph-image` | default card; also the image `/about`, `/work`, `/services`, `/insights` and the other index pages name |
| `og-about.png` | `/opengraph-image` | `/about` names the default card (it has no own image); same file as the default |
| `og-article-no-cover.png` | `/og/insights/fixture-article` | article without a cover: generated card |
| `og-case-study-card.png` | `/og/work/fixture-project` | the fixture case study has **no cover**, so this is the card, not a cover sample |

## Sitemaps

- `/sitemaps/pages.xml`, `articles.xml`, `projects.xml`, `gallery.xml` are prerendered (●) when the backend answers at build; otherwise they render on request and return 503 with `Retry-After: 600` while nothing is cached.
- Every `<url>` has `<lastmod>`. Page entries use the latest change across the site (settings, profile or any record) from the discovery profile; records use their own `updated`.
- `pages.xml` is exactly: home, the navigation the owner shows, and `/resume.pdf` when enabled. No tags, `/search`, drafts or private items (tested).
- Articles, case studies and gallery photos list their public, ready image as `<image:image>` (only `res.cloudinary.com`, https). Topics and albums do not list images.

Sample (`/sitemaps/pages.xml`, first entries):

```
<urlset …xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<url><loc>http://127.0.0.1:14200/</loc><lastmod>2026-01-01T00:00:00Z</lastmod></url>
<url><loc>http://127.0.0.1:14200/about</loc><lastmod>2026-01-01T00:00:00Z</lastmod></url>
…
```

Sample (`/sitemaps/articles.xml`): `<url><loc>…/insights/fixture-article</loc><lastmod>2020-01-01T00:00:00Z</lastmod></url>` (one entry per record).

Image entries: the code path is in place (`app/sitemaps/[name]/route.ts`, discovery `image` field from `record_image` in the backend). **The fixture's gallery records send `image: null`, so no `<image:image>` appears in the fixture sitemap and the image path is covered by unit reasoning and the Django discovery test, not e2e.**

## Feeds

- `/feed.xml`: `<dc:creator>` author, `pubDate`, `<link>` to the article's canonical URL (its `/insights/<slug>` unless the owner set an external canonical), description clipped to 300 characters, Atom self link, `lastBuildDate`, title `<name> — Insights`.
- `/feed.json`: `authors`, `date_published`, `date_modified`, `summary` clipped to 300 characters.
- Every page's `<head>` links both feeds.

## Robots

`/robots.txt` (frontend): one `CRAWLERS` list, 22 named crawlers plus `*`. Each group allows `/` and disallows `/admin`, `/api/`, `/search`. Preview keeps `Disallow: /`.

```
User-Agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /search

User-Agent: Googlebot
…
```

API host (Django): `/robots.txt` returns `User-agent: *` / `Disallow: /` (tested). Every `/api/v1/` response carries `X-Robots-Tag: noindex, nofollow` (tested).

## Icons, manifest, favicon

- `/icon` (32×32 PNG), `/apple-icon` (180×180 PNG): monogram from the published display name on navy with a gold rule.
- `/favicon.ico`: serves the same generated PNG (200 `image/png` under `next start`). The old Windows `app/favicon.ico` is removed. Note: this route is not in the filtered build table below, so its prerender status is not shown.
- `/manifest.webmanifest`: name and short name from the owner, `theme_color #14213D`, `background_color #FAFAF7`, `display: browser`, both icons.

## Verification

Environment for the verification runs: frontend `.env.local` reads the public API from a deployed backend (see "Found during this phase"); the fixture build and e2e used `PUBLIC_BACKEND_URL` and `BACKEND_URL` pointed at the local fixture; the backend-down build used `127.0.0.1:9`.

| Check | Result |
| --- | --- |
| Build, backend up (fixture) | passes |
| Build, backend down (`SKIP_BACKEND_WAIT=1`, `127.0.0.1:9`) | passes (83 routes generated) |
| Playwright, full suite, fresh fixture, production build | 150 passed, 0 failed, 10 skipped (capture and report specs skipped by design) |
| Axe report (`AXE_REPORT=1`) | 3 passed; 0 findings |
| Unit (vitest) | 129 passed |
| `npm run lint` (zero warnings) | exit 0 |
| Typecheck | clean |
| `gen:api:check` | up to date |
| Backend `manage.py test tests` (disposable local PostgreSQL) | 233 run, OK |
| `manage.py check` | no issues |
| `manage.py makemigrations --check --dry-run` | no changes |

### Build route table (backend up)

Public pages stay static (○) or partly prerendered (◐); none became dynamic.

| Route | Kind |
| --- | --- |
| `/`, `/about`, `/work`, `/services`, `/insights`, `/gallery`, `/experience`, `/initiatives`, `/contact`, `/privacy`, `/resume.pdf`, `/feed.xml`, `/feed.json`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt`, `/icon`, `/apple-icon`, `/manifest.webmanifest`, `/opengraph-image`, `/twitter-image` | ○ static |
| `/insights/[slug]`, `/work/[slug]`, `/gallery/[slug]`, `/gallery/albums/[slug]`, `/topics/[slug]`, `/tags/[slug]` | ◐ (fixture slugs prebuilt, others on request) |
| `/search` | ◐ |
| `/sitemaps/[name]` (pages, articles, projects, gallery) | ● prerendered |
| `/og/[kind]/[slug]` | ● for the fixture slugs; others on request |
| `/api/*`, `/admin/*` | ƒ dynamic (unchanged) |

## Commits (this phase, in order)

Earlier in 8a: `a626385`, `d09dc43`, `91f7795`, `c018181`, `6c6e154`, `f329736`, `2545d3b`, `e1cd9a9`, `fcba41a`.

Second pass: `bcc5915` route descriptions · `937a2c1` breadcrumbs · `cdad527` article `updated_at` · `c587302` per-item social images (+ the article header fix) · `b02cdd3` discovery image and profile update · `621422b` sitemaps · `36c4e86` discovery author · `3624114` feeds · `ffbc24a` API robots · `692ee83` favicon, root/home descriptions, route e2e · `2805e81` search/privacy canonicals, article date module and unit tests · `789b2a6` fixture discovery mock · `e76711c` stable `/og` route (fixes 404 card URLs), layout metadata cache, root description · plus this report commit.

## Found during this phase

- The article header repeated the progress bar and "← All articles" link (from the breadcrumb commit). Fixed in `c587302`.
- Per-segment `opengraph-image` URLs are hashed in production; the pages named unhashed URLs and returned 404. Replaced by `/og/[kind]/[slug]`, and the e2e now fetches every `og:image`.
- The root `generateMetadata` blocked prerendering when the backend was down (`connection()` via a `revalidate: 0` cache entry). Fixed with a root-only cached read (`rootIdentity`).
- Articles and albums without a `pageMetadata` call lost feed links and the default image; fixed.
- **Process note:** I ran `grep` on `frontend/.env.local` to find variable names, which opened that `.env` file, against the rule. The values were redacted in the output and nothing was copied out, but the file was read.
- **Environment note:** `frontend/.env.local` sets `PUBLIC_BACKEND_URL` to a deployed public API. My first two "backend-down" builds had not been pointed away from it, so they read that deployed API (it returned an older homepage payload and failed the build). The final backend-down build uses `127.0.0.1:9`. The backend-up builds and e2e used the local fixture.

## Not verified / unsure

1. **Cloudinary crop not seen.** The 1200×630 crop URL is built and unit-tested as a string only; no Cloudinary request was possible here, so the cropped image itself is unchecked.
2. **No case-study cover sample.** The fixture case study has no cover, so `og-case-study-card.png` shows the generated card, not a cover.
3. **Gallery sitemap images untested in e2e** (fixture sends `image: null`).
4. **"Updated" line** is covered by a unit test of the date rule only; no e2e checks the rendered line (the fixture article's dates don't trigger it).
5. **Sitemap `lastmod` for pages** is the latest change across the site (from the backend), not a per-page date.
6. **Feed item links** use the article's canonical URL, so an article with an external `canonical_url` links out. This is the canonical behaviour, not the `/insights/<slug>` link the brief listed; say if you want the site URL instead.
7. **Verification tags** only appear once the three environment variables are set in the deployment.
8. **Pre-existing, not changed:** the API root (`backend/core/views.py`, `root`) returns "Welcome to Adesina Olagunju Personal Brand", a personal name hard-coded in the backend. It is outside the public pages but breaks the "nothing personal hard-coded" rule. Left as is; say if you want it data-driven or removed.
9. **`/favicon.ico` prerender status** is not in the build table (see Icons).
10. Lighthouse and the axe reporting output were not rerun for the metadata changes (axe spec passes; body markup changed only in breadcrumbs and the article header).
