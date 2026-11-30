# Phase 21 — Global search and discovery

**COMPLETED WITH WARNINGS.** Public search, keyboard-accessible discovery, PostgreSQL full-text matching and functional indexes are implemented and verified against isolated fixtures. **Gate: PASS for implementation and isolated functional checks; BLOCKED for production-scale performance acceptance** until the owner benchmarks representative data and concurrency. No production data, production migration, deployment, live email, credentials or Git configuration was changed.

## Scope

- PostgreSQL searches approved, currently published biography, identity sections, articles, projects, gallery entries, credentials and initiatives. Titles are weighted above bodies using English full-text search and `SearchRank`.
- Existing public managers enforce publication dates, approvals, public profiles, identity privacy, project confidentiality and gallery consent/asset visibility. The same first-public-profile and public site-settings selection used by existing public endpoints is applied. Private notes and unapproved child records are not searched.
- Queries are limited to 150 characters, results to 10 per page, and pages to 1–100. Results across the seven sources are merged by rank with deterministic tie-breaks. Each source contributes at most `page × 10` rows; count queries and rank sorting still scale with matching content.
- The API returns **plain-text** snippets, never trusted HTML. React escapes result titles, snippets and query text; the Chrome test checked literal script markup remains escaped in server-rendered output. API consumers must likewise render snippets as text, not insert them as HTML.
- `/search` server-renders URL-driven results, grouped on each page, with empty, unavailable and Suspense loading states. It and the search API carry noindex directives. The header Search button opens a native modal, with labelled input, 300 ms debounced suggestions, abort on query changes, keyboard submission, Escape close and focus restoration.
- SQLite uses a simple case-insensitive development/test fallback, not PostgreSQL ranking or stemming. PostgreSQL is the intended production backend.

## Files changed

- Backend: `backend/core/search_views.py` (new), `backend/core/urls.py`, `backend/core/migrations/0021_phase21_search_indexes.py` (new), `backend/tests/test_search.py` (new).
- Frontend: `frontend/lib/public-search.ts`, `frontend/app/api/search/route.ts`, `frontend/app/(public)/search/page.tsx`, `frontend/components/public/search-dialog.tsx` (new); `frontend/components/public/shell.tsx`, `frontend/app/globals.css`.
- Evidence: `report/assets/phase-21/search-dialog-mobile.png`, `search-results-mobile.png`, `search-results-desktop.png`, and this report. Screenshots contain synthetic isolated fixture content.
- Dependencies: none added or removed. Existing dependency managers were retained.

## Migration, routes and environment

- Migration `core.0021_phase21_search_indexes` creates seven functional PostgreSQL GIN indexes, one per searched model, using the same weighted expressions as the query. It is a no-op on SQLite and was applied only to isolated test and browser databases. It has not been applied to production or `backend/db.sqlite3`.
- Django: `GET /api/v1/public/search?q=…&page=…` returns `query`, `page`, `page_size`, `count` and a bounded list of `{group,title,snippet,url}`. Invalid length or page returns 400. Responses use `no-store` and `X-Robots-Tag: noindex, nofollow`.
- Next.js: `GET /search?q=…&page=…` and `GET /api/search?q=…` for up to five suggestions. The latter returns a generic 503 when the backend is unavailable.
- Environment variable names used by the implementation/tests: `BACKEND_URL`, `SITE_PROFILE_SLUG`, `NEXT_PUBLIC_SITE_URL`, `CLOUDINARY_CLOUD_NAME`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `PYTHONPATH`, `SECRET_KEY`. No new production configuration names or dependencies were introduced. Test-only settings modules and browser data are under `/tmp/opencode/`; no real environment values are reproduced here.

## Verification

Commands below are the commands run; synthetic test-only environment values are redacted as required. Commands are from the repository root unless noted. `DJANGO_SETTINGS_MODULE` was set to the isolated test settings for Django checks, migrations and SQLite tests; dotenv loading was disabled. No configured `DATABASE_URL` was used.

```text
DJANGO_SETTINGS_MODULE=<isolated test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

DJANGO_SETTINGS_MODULE=<isolated test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

DJANGO_SETTINGS_MODULE=<isolated test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 161 tests in 22.559s
OK (skipped=4)
```

The four SQLite skips are two newsletter PostgreSQL concurrency placeholders and two search PostgreSQL-only tests. A subsequent targeted SQLite run after adding an identity-link assertion reported `Ran 4 tests … OK (skipped=2)`.

```text
PYTHONPATH=<isolated test module path> DJANGO_SETTINGS_MODULE=<disposable PostgreSQL test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py test tests.test_search --verbosity 1 --noinput
Ran 4 tests in 0.622s
OK
```

The PostgreSQL run created and destroyed the explicitly named disposable test database in the temporary cluster under `/tmp/opencode/`. It exercised real English full-text matching, title-over-body relevance, special characters, draft/private/confidential/consent exclusion and pagination. An `EXPLAIN` assertion with sequential scans disabled verified the initiative functional GIN index is usable. This verifies index compatibility, **not** production planner choice or latency under realistic load. The temporary PostgreSQL cluster was stopped after testing.

From `frontend/`:

```text
npm run lint
> eslint

npm run typecheck
> tsc --noEmit --incremental false

CLOUDINARY_CLOUD_NAME=<synthetic fixture name> npm run build
✓ Compiled successfully in 5.5s
✓ Generating static pages using 3 workers (66/66) in 3.8s
```

`git diff --check` passed for tracked changes. There is no frontend npm test script.

The isolated browser fixture was migrated and seeded into a new SQLite database under `/tmp/opencode/`, then Django, production `next start` and headless Chrome were started on separate local ports. From the repository root:

```text
node /tmp/opencode/phase21_browser.mjs
Keyboard dialog, debounce suggestions, Escape focus restoration, form search, server rendering, noindex, draft exclusion, snippet escaping and 390px overflow: passed; 3 screenshots.
```

The browser harness and settings/seed modules live in `/tmp/opencode/`, so reproducing this exact command requires retaining those temporary files or recreating the isolated fixture. It did not touch the existing SQLite database. Initial browser attempts exposed two harness issues (native Space needed for CDP activation and waiting for navigation) and a real Escape issue: a search input cleared its value instead of closing the dialog. Escape handling was added and the final run passed. No tablet, screen-reader, real-device or comprehensive accessibility audit was run.

## Security, limitations and owner actions

- Search uses parameterized Django queries, bounded inputs and output, `no-store` and noindex; punctuation is passed to PostgreSQL's plain text query parser, not interpolated SQL.
- Results are restricted to the same first published profile used by existing public endpoints. The frontend's configured profile should match that profile; multi-profile search/selection is not implemented.
- English stemming is used on PostgreSQL; stemming, ranking and punctuation behavior differ in the SQLite fallback. Suggestions are debounced full search results, not prefix/autocomplete indexing.
- Biography sections, credentials and initiatives link to their existing section/list pages where no dedicated detail route exists. Pagination groups only the current page and is capped at 100 pages; it does not provide an unbounded export.
- Search excludes related project sections and other child records not listed in the search sources; only explicitly selected public fields are indexed. Raw API snippets are plain text, not HTML-safe fragments; downstream clients must escape them.
- The `EXPLAIN` check proves one representative functional GIN index can be used with sequential scans disabled. Realistic dataset sizing, all-index planner selection, concurrency, response-time targets, rate limiting at the edge and production `EXPLAIN ANALYZE` were not tested. The owner should benchmark a safe representative environment and provision appropriate public search rate limits before production acceptance.
- Confirm a safe target and backup, then review the migration plan and explicitly approve/apply migration 0021 through the normal deployment process. This work did not run a production migration. A large existing table may require an approved low-traffic migration window because these indexes are not built concurrently.

## Rollback

Revert only the Phase 21 files listed above without discarding earlier work. The reverse migration removes the seven search indexes only on PostgreSQL; running it against any non-disposable database requires explicit owner approval. No application content is deleted by the migration. Preserve all unrelated work and credentials.
