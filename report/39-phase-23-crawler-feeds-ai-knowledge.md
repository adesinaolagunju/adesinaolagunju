# Phase 23 — Crawler feeds and AI-readable knowledge

**COMPLETED WITH WARNINGS.** Publication-filtered discovery data, segmented sitemaps, RSS/JSON feeds, public knowledge and optional llms files are implemented. Isolated backend tests, frontend checks, production build and a real Django + Next.js fixture smoke test passed. **Gate: PASS for the isolated checks performed; BLOCKED for complete production crawler acceptance** until the owner chooses a training-crawler preference, configures the canonical origin and verifies real production content and crawler behavior. No production data or configuration was changed.

## Scope and files

- `backend/core/knowledge_views.py`: explicit public profile and record serializers and `GET /api/v1/public/discovery/<slug>`. A published approved profile and site settings are required. Article, project and gallery records are selected through existing public managers at request time; noindex articles, drafts, unapproved/future records, confidential projects and non-consented/private/unready gallery assets are excluded. Records have stable kind/PK identifiers, absolute URLs, publication and update timestamps and bounded public summaries.
- `backend/core/urls.py`, `backend/config/settings.py`, `backend/.env.example`: route and new `PUBLIC_SITE_URL` setting. Missing or invalid origin returns 503 rather than constructing links from an untrusted request Host header.
- `backend/tests/test_discovery.py`: isolation, publication gating, scheduled/future and noindex exclusion, project confidentiality, gallery consent, stable IDs/absolute URLs and configuration failure.
- `frontend/lib/discovery.ts`, `frontend/lib/llms.ts`: uncached discovery fetch, XML escaping and curated plain-text rendering.
- `frontend/app/robots.ts`: wildcard and explicit Googlebot, OAI-SearchBot and Claude-SearchBot public-path rules, with admin, API and newsletter exclusions. `frontend/app/sitemap.xml/route.ts` is now a sitemap index; `frontend/app/sitemaps/[name]/route.ts` supplies pages, articles, projects and gallery segments.
- New `/feed.xml`, `/feed.json`, `/knowledge`, `/llms.txt` and `/llms-full.txt` routes. New `frontend/scripts/verify-discovery.py` and `docs/discovery-feeds.md`.
- No migrations or dependencies added. Phase 22B migration 0022 was exercised only as part of isolated test database setup.

## API, routes and environment

- Django: `GET /api/v1/public/discovery/<slug>` provides public `profile` and `records`; returns 404 for unavailable profile/settings and 503 if the backend canonical origin is missing or invalid. Responses are `no-store`.
- Sitemap index: `/sitemap.xml`; segments: `/sitemaps/pages.xml`, `/sitemaps/articles.xml`, `/sitemaps/projects.xml`, `/sitemaps/gallery.xml`. Segments return 503 if discovery is unavailable; external article canonical URLs are omitted from the site's own sitemap.
- `/feed.xml` serves RSS 2.0; `/feed.json` serves JSON Feed 1.1; `/llms.txt` and `/llms-full.txt` serve plain text. `/knowledge` renders approved public profile and links.
- Environment names: `PUBLIC_SITE_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `BACKEND_URL`, `DISCOVERY_TEST_ORIGIN`, `CLOUDINARY_CLOUD_NAME`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `PYTHONPATH`, `SECRET_KEY`. Set the backend and frontend public origins to the same owner-approved canonical origin. No values or secrets are recorded here.

## Crawler policies and owner preference

Reviewed current official documentation on 29 November 2026: [OpenAI crawlers](https://platform.openai.com/docs/bots), [Anthropic crawlers](https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler), and [Google common crawlers and Google-Extended](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers). OpenAI distinguishes OAI-SearchBot from GPTBot; Anthropic distinguishes Claude-SearchBot from ClaudeBot and user-initiated Claude-User; Google-Extended controls specified Gemini training **and grounding** uses independently of Google Search inclusion.

The owner has **not specified a training preference**. The existing wildcard public-crawl policy is retained; therefore training crawlers are currently permitted on public paths, not affirmatively endorsed by the owner. The owner should explicitly decide whether to alter GPTBot, ClaudeBot and Google-Extended rules. See `docs/discovery-feeds.md`. Robots is advisory and is **not security**; authorization remains the protection for administrative/private data. `llms.txt` is optional and no AI citation, ingestion, training choice, indexing or ranking is guaranteed.

## Verification

Commands below were run from the repository root unless stated. Environment values are redacted, including synthetic fixture values, to follow the environment-name-only requirement. Executable names and arguments are shown.

```text
DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 165 tests in 21.059s
OK (skipped=4)
```

The four skips are existing PostgreSQL-only newsletter and search tests; they were not claimed as passed. Targeted `tests.test_discovery` passed two tests using an isolated SQLite test database.

From `frontend/`:

```text
npm run lint
> eslint

npm run typecheck
> tsc --noEmit --incremental false

CLOUDINARY_CLOUD_NAME=<synthetic fixture name> npm run build
✓ Compiled successfully in 3.2s
✓ Generating static pages using 3 workers (71/71) in 3.2s
```

`git diff --check` passed for tracked changes. There is no frontend npm test script.

From `frontend/`, against a real local Django and production Next.js server using an existing isolated Phase 22B SQLite fixture:

```text
DISCOVERY_TEST_ORIGIN=<local fixture origin> python3 scripts/verify-discovery.py
Sitemap index and segments, RSS XML, JSON Feed, knowledge, llms files, robots and fixture links passed.
```

The script parsed the sitemap index, each XML segment and RSS, parsed JSON Feed, checked content types, a synthetic article and its HTTPS URL, knowledge and llms output, and selected robots directives. The backend tests separately exercised draft/future/noindex/confidential/consent exclusions. Test servers were stopped. No browser screenshots were captured; `/knowledge` was checked as raw HTML, not with a visual or accessibility audit.

Web search returned HTTP 402 during an earlier attempt; direct official documentation fetches subsequently succeeded. No external validator or live crawler was contacted.

## Limitations and owner actions

- Discovery returns at most 5,000 records per type, RSS/JSON Feed at most 100 articles and llms-full at most 100 items per type. There is no pagination beyond these limits; large sites need segmented pagination and scale testing before treating sitemaps as exhaustive.
- The sitemap page segment derives currently visible primary navigation but does not fully enumerate all identity subpages or article taxonomy pages. Existing Phase 22/22B canonical and route-inventory limitations remain. Same-origin absolute canonical overrides are included if the backend returns them; external overrides are excluded from sitemap segments.
- Local integration used a small synthetic fixture. It did not crawl every generated link, exercise real crawler IPs or validate sitemap limits, external feeds, all media types, accessibility or production configuration. The persistent smoke script assumes a separately prepared and running localhost fixture stack.
- Owner must select and document the desired training-crawler policy, configure matching canonical origins, review approved public content and run production-safe validation before deployment. `PUBLIC_SITE_URL` is a new required backend setting for these outputs.
- AI-readable files and crawler rules do not guarantee AI citation or prevent misuse by noncompliant crawlers.

## Rollback

Revert only the Phase 23 files and changes listed above, restoring the prior sitemap route and robots rules without discarding earlier work. No schema migration or data rollback is required. No commit, push, deployment, credential change, production migration, live email or production-data modification was performed.
