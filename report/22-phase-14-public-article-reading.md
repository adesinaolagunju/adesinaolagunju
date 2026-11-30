# Phase 14 — Public article reading experience

**Status: IMPLEMENTED — VERIFICATION PENDING.** The public reading API and server-rendered article pages are implemented and isolated verification passes. Real content, production infrastructure, Cloudinary delivery and human accessibility/device review remain pending.

**Gate: PASS for implementation and isolated verification; BLOCKED for production acceptance** until the owner approves actual content and completes production and accessibility review.

## Scope

- Added paginated public article lists, category and tag archives, and public details with up to three related articles in the same category. Existing `/api/v1/public/writing` behavior remains unchanged.
- Added `/articles`, `/articles/[slug]`, `/articles/category/[slug]` and `/articles/tag/[slug]`: featured story, cards, search and taxonomy filters, serif reading body, desktop sticky and mobile tables of contents, reading progress, server-side syntax highlighting, captions, public references, author card, related articles and copy-link sharing.
- Article body HTML is rendered on the server from the existing validated, server-derived `safe_html`. An article-body H1 is presented as H2 beneath the page H1. Code highlighting is applied only for recognised language identifiers.
- Added article metadata and canonical URLs, respecting the existing validated editorial canonical override. `/writing` now links to the article experience without removing the existing landing page.
- All fixture content is synthetic. No live data, credentials, Git configuration, `backend/db.sqlite3`, or production environment was changed; no commit, push, deployment or live email was performed.

## Files changed

- Backend: `backend/core/article_views.py`, `backend/core/article_serializers.py`, `backend/core/urls.py`, `backend/tests/test_writing.py`.
- Frontend: `frontend/app/(public)/articles/page.tsx`, `frontend/app/(public)/articles/[slug]/page.tsx`, `frontend/app/(public)/articles/category/[slug]/page.tsx`, `frontend/app/(public)/articles/tag/[slug]/page.tsx`, `frontend/components/public/article-pages.tsx`, `frontend/components/public/article-interactions.tsx`, `frontend/lib/public-articles.ts`, `frontend/components/public/writing-pages.tsx`, `frontend/app/globals.css`, `frontend/lib/schema.generated.ts`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/scripts/capture-reading.mjs`.
- Documentation and evidence: `docs/writing.md`, `docs/api.md`, this report and `report/assets/phase-14/`.

## Migrations, dependencies, API and routes

- No model changes or new migrations. Migration consistency reported no changes; no live migration was applied.
- Added `highlight.js` via the existing npm dependency manager for server-side syntax highlighting. `npm install highlight.js` added one package, audited 460 packages and found no vulnerabilities.
- New public API: `GET /api/v1/public/articles`, `GET /api/v1/public/articles/<slug>`, `GET /api/v1/public/articles/category/<slug>`, `GET /api/v1/public/articles/tag/<slug>`. Lists accept `page`, `search`, `category` and `tag`; pages have nine results and deterministic featured/order/time/ID ordering. Missing archive terms, articles and out-of-range pages return backend 404.
- New frontend routes are `/articles`, `/articles/<slug>`, `/articles/category/<slug>` and `/articles/tag/<slug>`. Detail metadata uses the approved canonical override, otherwise the configured site origin plus article path. Sharing copies the site article URL.
- Environment variable names only: `SECRET_KEY`, `DATABASE_URL`, `PYTHON_DOTENV_DISABLED`, `DJANGO_SETTINGS_MODULE`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `ARTICLE_SCREENSHOT_DIR`. No values or secrets are included in this report.

## Security and privacy

- Public queries start from the existing publication-aware article manager and require a visible profile and site settings. Draft, future-dated and archived articles are excluded from listing, archives, details and related articles.
- References are returned only through the existing public-reference manager. Private notes are not serialized; safe reference URLs are checked by the existing backend serializer.
- Rich text is rendered from server-derived, allowlisted HTML, not client-provided HTML. Unknown content types and arbitrary iframe/script content remain rejected by Phase 13 validation. Highlighting runs over already-escaped code blocks with an allowlisted language name and escapes output through highlight.js.
- Public fetches are uncached, use a timeout and reject redirects. Public API responses retain `no-store`. Images use the existing media URL checks; test image bytes were locally intercepted.

## Verification evidence

All commands were run in isolated test settings; the synthetic `SECRET_KEY` below is a test-only value, not a production credential. No configured PostgreSQL database or production content was used.

- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` → `No changes detected`.
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` → `Ran 69 tests in 16.866s` / `OK`. The new isolated test checks pagination without duplicate records, out-of-range 404, category/tag archives, draft 404, related-article privacy and published-only references.
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py spectacular --validate --file /tmp/opencode/phase14-schema.json` → completed with no output and no validation warnings/errors.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/phase14-schema.json -o lib/schema.generated.ts` → regenerated successfully with `openapi-typescript 7.13.0`.
- From `frontend/`: `npm run lint`, `npm run typecheck`, `npm run build` → all passed; production build generated 37 routes, including all four new article routes.
- From `frontend/`: `npm audit --omit=dev --audit-level=low` → `found 0 vulnerabilities`.
- From root: `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py` → passed the existing BFF/Studio/publication regression including rich-text workflows.
- From `frontend/`: `ARTICLE_SCREENSHOT_DIR=../report/assets/phase-14 node scripts/capture-reading.mjs` → `Public article HTML, draft isolation, category/tag archives, headings, code overflow, copy link, responsive layouts and fixture screenshots verified; Phase 13 writing/editor regression passed.` The script checks raw server HTML, escaped script text, a draft not-found page, mobile/desktop horizontal overflow, code block scrolling, a single page H1, TOC anchor, supported-language highlighting and the exact copied URL. It also captures a wide table within the mobile viewport.
- From root: `git diff --check` → passed for tracked changes.

## Failures and checks not run

- Initial OpenAPI validation reported a duplicate operation ID for the list and archive views. Explicit archive view operation IDs resolved it; final validation was clean.
- `venv/bin/python -c 'import pygments; print(pygments.__version__)'` failed because Pygments was not installed. The implementation instead uses the npm `highlight.js` package and does not add a backend dependency.
- Live PostgreSQL, real Cloudinary delivery, actual owner content, screen-reader review, real-device testing and production deployment were not run. The browser fixture intercepts synthetic media and does not demonstrate production delivery.
- The browser fixture checks the rendered not-found state and absence of draft text. With the existing Next.js partial-prerendered streamed shell, frontend not-found responses may already have started as HTTP 200; backend missing-resource responses were verified as HTTP 404.
- Clipboard was tested with a browser fixture stub; actual browser permission behavior depends on a secure context. Code highlighting falls back to unhighlighted code for unsupported language identifiers.

## UX evidence

Synthetic fixture screenshots: [listing desktop](assets/phase-14/articles-desktop.png), [listing mobile](assets/phase-14/articles-mobile.png), [article desktop](assets/phase-14/article-desktop.png), [article mobile](assets/phase-14/article-mobile.png), [category mobile](assets/phase-14/category-mobile.png), and [tag mobile](assets/phase-14/tag-mobile.png). The same capture also records the existing writing/editor regression states. Placeholder images are intercepted test bytes, not production media.

## Owner actions and limitations

- Supply and approve article copy, categories, tags, public references, authorship, media, SEO values and publication times. Ensure the parent profile and site settings are published.
- Configure the public site origin and Cloudinary settings, then verify real image delivery, canonical metadata, clipboard behavior, screen-reader navigation and responsive layouts on real devices.
- Related articles currently use the same published category only; there is no similarity-ranking service. Pagination is offset-based with deterministic ordering, so adding or removing articles between page requests can shift results.
- The existing sitemap still advertises `/writing`; individual `/articles/<slug>` URLs are not enumerated in this phase. The article detail returns the not-found view if the backend is unavailable, as well as when an article is absent.
- The pre-existing credential-exposure warning remains an owner-side action. No credentials were rotated or revoked.

## Rollback

Revert only the Phase 14 files and changes listed above, including the npm dependency and lockfile update, preserving unrelated work and previous phases. No database rollback is needed because no migration was introduced. All changes remain uncommitted.
