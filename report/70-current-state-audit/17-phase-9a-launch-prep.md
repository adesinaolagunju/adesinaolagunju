# Phase 9a: launch preparation

Branch: `restructure/phase-9a-launch-prep` (from `restructure/phase-8b-structured-data`). Not pushed, not merged, not deployed.
The owner's runbook is `docs/launch-runbook.md`. Nothing in this phase connected to the production database, migrated
anything, or opened a `.env*` file.

## 1. Clean-up

**Obsolete scripts deleted** (each one called a removed route, and was a one-off screenshot or check):
`frontend/scripts/capture-accessibility.mjs`, `capture-articles.mjs`, `capture-contact.mjs`, `capture-editorial.mjs`,
`capture-gallery.mjs`, `capture-home.mjs`, `capture-portfolio.mjs`, `capture-professional.mjs`, `capture-reading.mjs`,
`verify-seo-html.mjs` (superseded by `seo:audit`), and `verify-discovery.py` (superseded by `smoke`). The docs that named
them (`writing.md`, `portfolio.md`, `discovery-feeds.md`) now say so.

**Kept on purpose:** `capture-career`, `capture-identity`, `capture-public`, `capture-security`, `capture-studio` (no removed
routes). The redirect tests in `insights-work-gallery.spec.ts` and `about-experience-services.spec.ts` name the old URLs
because they test that those URLs redirect. The migration `0028_remove_newsletter_feature` and the earlier newsletter
migrations stay: migrations are history.

**Grep proof** (after the deletions and the analytics-panel fix):

- Quoted removed page URLs (`/writing`, `/portfolio`, `/profile`, `/knowledge`, `/articles`) outside `/api/`:
  only in `next.config.ts` (the permanent redirects), `scripts/smoke.mjs` (the three old-URL checks), and the two redirect
  specs. One real miss was found and fixed: the admin analytics panel linked to `/articles/<slug>` and `/portfolio/<slug>`
  (commit `0d04487`).
- Newsletter outside migrations and history: `backend/tests/test_visibility_migration.py` (names migration 0028),
  and `docs/launch-runbook.md` (the warning about 0028). Nothing in app code.
- Remaining `capture-*` scripts: the five listed above.

**Stale environment example entries removed:** `PUBLIC_CONTACT_EMAIL` and `PUBLIC_WHATSAPP_NUMBER` (nothing reads them;
contact details are set in Studio).

**Unused dependencies removed** (verified by importing code and by reading the package files):
- frontend: `@tiptap/extension-link` and `@tiptap/extension-underline` (StarterKit bundles them), and
  `@tiptap/extension-table-cell`, `-table-header`, `-table-row` (TableKit bundles them). `package-lock.json` updated.
  Kept on purpose: `@tiptap/pm` (ProseMirror, a required runtime peer of tiptap core), `@tailwindcss/turbopack` (used
  by `next.config.ts`), `chrome-launcher` (used by the Lighthouse script), `highlight.js`, `openapi-typescript`,
  `jsdom`, `@vitest/coverage-v8`, `@axe-core/playwright`.
- backend `requirements.txt`: nothing removed. Each entry is used: Django, DRF, drf-spectacular, PyJWT (`jwt`),
  cryptography (TOTP), cloudinary, Pillow, python-dotenv and dj-database-url (settings), whitenoise (middleware),
  gunicorn (start command), psycopg (the PostgreSQL engine, not imported directly).

**Coverage folders:** `report/assets/phase-29/frontend-coverage/` is committed history (127 tracked files), so it is left
alone. `report/assets/phase-29/backend-coverage-html/` was ignored, generated output and was not tracked; it is deleted.

**Unchanged on purpose:** nothing else in `report/`. Old reports are history.

## 1b. CI (`.github/workflows/ci.yml`)

Changes:
- Synthetic `SECRET_KEY` values are 50+ characters (the backend job's key is 59; the production-validation keys were 40
  and 37 and are now 60 and 61). Django's `check --deploy` warning W009 is cleared.
- The **frontend job** now has its own PostgreSQL 16 service (`gen:api:check` imports the Django settings), with the
  password in `POSTGRES_TEST_URL` (before, the URL had no password, which a password-protected service refuses).
  `TEST_DATABASE_NAME` is set. `db_guard` accepts `127.0.0.1`.
- Every backend-related variable of the frontend job is the explicit fixture value (`tests/e2e/fixture-env.mjs`), with
  the verification and IndexNow variables set empty. `.env.local` never applies.
- The e2e build (`npm run build:e2e`) now runs against a fixture the job starts, instead of a plain build with no backend
  (the local verification used the fixture build). The fixture is stopped before Playwright starts its own.
- The plain production build still runs with `SKIP_BACKEND_WAIT=1` (no backend in CI), as before.

**What to look for on the first GitHub run:**
1. `npm ci` fails with "package.json and package-lock.json are not in sync" → the lockfile edit was not committed with
   `package.json`. (It is, in `ddc680f`; check.)
2. Backend: the Postgres service must be healthy before the steps run (the service block waits). A "connection refused"
   on 5432 means the port mapping differs on the runner.
3. Backend: `manage.py test` may take longer than the earlier local run (236 tests, about 1 minute locally); the job's
   default timeout is 6 hours, so this is only a note.
4. Frontend and backend: both jobs use Python 3.14 from `setup-python`, matching `render.yaml` (`PYTHON_VERSION=3.14.4`).
   If the runner does not offer 3.14, both setup steps fail together; the fix is to change the version in both places.
5. Frontend: `Generated API types are up to date` depends on the schema export being identical on the runner. A diff
   means the generated types were not regenerated after a backend change.
6. Frontend: the fixture starts in the background (`node ... &`) and a health check waits for it. If that step fails,
   the fixture's output is in `fixture.log` on the runner. The job uploads only `report/assets/phase-29`, so add
   `frontend/fixture.log` and `frontend/image-host.log` to the upload step if you need them from a failed run.
7. Frontend: `npx playwright install --with-deps chromium` needs the Ubuntu package mirror; a network failure here is
   not a code failure.
8. Frontend: the Playwright config starts the fixture on port 14201. If a previous step left a fixture running, the
   webServer fails with "port in use" (the job stops it first; check the `pkill` step ran).
9. Lint and the unit tests run exactly as they do locally (`npm run lint` has zero warnings; `vitest run` 189 tests).

I could not run GitHub here. The workflow parses as YAML and has the expected jobs and steps.

## 2. Deployment configuration

**`render.yaml` (summary of the diff):**
- Added: `DJANGO_SETTINGS_MODULE=config.settings`, `ADMIN_ACCESS_TOKEN_MINUTES=60`, `ADMIN_REFRESH_TOKEN_DAYS=30`,
  `ADMIN_SESSION_DAYS=30`, `ANALYTICS_RETENTION_DAYS=90`, `ANALYTICS_AUDIT_RETENTION_DAYS=365`,
  `DATABASE_CONN_MAX_AGE=60`, `SITE_PROFILE_SLUG` (sync:false), `TRUST_X_FORWARDED_PROTO` (fixed).
- Removed: nothing. No `NEWSLETTER_*` variable had ever been in `render.yaml`.
- Start command: `python manage.py migrate --noinput && gunicorn ...`. The free plan has no `preDeployCommand` (Render
  documents it for paid services only), so migrations run at the start of every instance. Auto-deploy stays off.
- Secrets and site values are `sync: false` (15 of 30 variables). Values are set in the Render dashboard only.
- The health check (`/api/v1/health/ready`) is unchanged. The service name is unchanged: renaming it would create a new
  service and a new URL.

**Vercel: production and preview variables** are in `docs/launch-runbook.md`, section 4, as a table. The short form:

| Variable | Production | Preview |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | the canonical https origin | the same origin |
| `BACKEND_URL` | the Render API origin | the same API, or a staging API (safer) |
| `PUBLIC_BACKEND_URL` | unset (uses `BACKEND_URL`) | unset |
| `INTERNAL_AUTH_SECRET` | = Render's | = the API's |
| `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `ANALYTICS_INGEST_SECRET` | set | set |
| `GOOGLE_/BING_/YANDEX_` verification | the tokens (after step 7 and 8) | empty |
| `INDEXNOW_KEY` | the key | empty (previews never send) |
| `PREVIEW_NOINDEX` | unset | `1` (recommended) |
| `PUBLIC_UPSTREAM_TIMEOUT_MS` | optional | optional |
| `SKIP_BACKEND_WAIT` | never | never |

`vercel.json` build command: `npm run preflight:canonical && npm run preflight:deploy && npm run build`.
`preflight:deploy` (`scripts/check-deploy-env.mjs`) is new: on a production build it fails if `SKIP_BACKEND_WAIT`,
`PREVIEW_NOINDEX`, a non-https or local backend URL, or a missing profile slug is set. Previews are never failed.
`npm run build` runs the backend wait (`prebuild`) before the build, as before.

**Previews stay noindex, and never send IndexNow:** robots disallows everything and the head is noindex when
`VERCEL_ENV=preview` (or `PREVIEW_NOINDEX`). `indexNowTarget` returns null on a preview. Both are unit-tested
(`tests/unit/deploy-env.test.ts`, `tests/unit/seo/indexnow.test.ts`).

## 3. Smoke test, audits, Lighthouse

- **`npm run smoke -- --base <site> --api <backend> [--preview] [--bypass-token <token>]`** (`scripts/smoke.mjs`):
  prints PASS, FAIL or SKIP per check and exits 1 on any FAIL. Covers the API (health, `X-Robots-Tag`, robots), the
  public pages, HSTS and CSP, robots (production names the crawlers and lists the sitemap; preview disallows everything),
  sitemaps with `lastmod`, one article, case study, photo, album and topic from the sitemap, the llms, feed, PDF,
  manifest, icon, favicon and Open Graph files, admin noindex, the three old URLs as one 308, and the not-found copy.
  The unknown-article check accepts 404 or noindex (the phase 5 deviation). Unit tests: 3.
- **`npm run seo:audit -- --base <origin> [--preview] [--bypass-token <token>] [--image-origin <origin>]`**:
  `--preview` treats noindex as expected; `--bypass-token` sends `x-vercel-protection-bypass` on every request.
- **`node tests/e2e/lighthouse.mjs --base <origin> [--bypass-token <token>] / /about ...`**: three runs per route, the
  median reported, with a pass or fail against the 7c targets (performance 85, TBT under 600 ms). Only a local run maps
  Cloudinary to the test image host. Output: `assets/phase-9a/lighthouse-<host>.json` (not produced here; see below).

## 4. Runbook

`docs/launch-runbook.md`: ten numbered steps for the owner (backup, pull request and CI, Render variables and
migrations, Vercel variables and preview checks, the domain, production smoke and audit, Search Console, Bing and
IndexNow, the uptime monitor, the first weeks). Each step has a check and an undo. Rollback covers the site, the backend
and the database (restore into a new database first).

## 5. Final verification (on the final code)

Run from a clean `.next`, with the fixture for e2e. The API checks use the real Django app on a disposable database
(`smoke9a` on the disposable local cluster), started with `DEBUG=True` (the local smoke cannot use HTTPS, and
`SECURE_SSL_REDIRECT` is on when `DEBUG` is off). `PYTHON_DOTENV_DISABLED=1` throughout.

| Check | Result |
| --- | --- |
| Backend `manage.py test tests` (disposable local PostgreSQL) | 236 run, OK |
| `manage.py check` | no issues |
| `manage.py makemigrations --check --dry-run` | no changes |
| Lint (`npm run lint`) | exit 0, zero errors, zero warnings |
| Typecheck | clean |
| Unit (vitest) | 189 passed |
| `gen:api:check` | up to date |
| Build with the backend up (`build:e2e`) | passes |
| Build with the backend down (`SKIP_BACKEND_WAIT=1`, explicit variables pointing at a closed port) | passes |
| Playwright, full, fresh fixture, production build | 156 passed, 0 failed, 10 skipped (capture and report specs by design) |
| Axe report | 3 passed, 0 findings |
| `npm run seo:audit` (fixture, clean build) | 16 pages, 0 errors, 0 warnings; `assets/phase-9a/seo-audit.json` and `.md` |
| `npm run smoke` (local production build + the real API, DEBUG on) | 43 passed, 0 failed, 0 skipped; `assets/phase-9a/smoke-local.txt` |
| Real API health (`/api/v1/health/ready`) | 200 |

**Not run in this phase:**
- Lighthouse: it needs a deployed preview (the runbook, step 4). The script is written and its flags were checked by
  reading, not by a run.
- `smoke --preview` and `seo:audit --preview`: they need a Vercel preview.
- GitHub Actions: not reachable from here.
- The preview's Deployment Protection bypass: needs a real deployment.

## Unsure: verify after deploy

Consolidated from every earlier phase's "Unsure" and "Owner steps" sections (reports 02, 04, 05, 06, 08, 11, 13, 14,
15, 16). Each line says how the runbook checks it.

| # | Item (source) | How it is checked |
| --- | --- | --- |
| 1 | Back up the production database before migration `0028` removes the newsletter data (02) | Runbook 1: `pg_dump -Fc`, `pg_restore --list` |
| 2 | Run the read-only visibility report before the deploy; check counts (a), (a2), (b), (c), especially (a2) gallery entries demoted for lack of consent (04) | Runbook 3, step 4 (run from your computer, read-only) |
| 3 | Migrations `0029` and `0030` run on the deploy; the reverse migration is approximate, so do not roll back migrations (04, 02) | Runbook 3: `showmigrations core` after the deploy; Rollback section |
| 4 | Cloudinary rename with a changed `to_type` was only tested with mocks; change one media item's visibility and check the asset (04) | Runbook 4, step 5 |
| 5 | Publish-together endpoint accepts `expected_settings_revision` but ignores it (04) | Not fixed. Use one owner session at a time when publishing several items; no runbook check |
| 6 | Unknown slugs answer 200 with noindex, not 404; a true 404 was not achieved (05) | Smoke accepts either (43 passed); decide later whether to fix |
| 7 | Stall on prerendered gallery and portfolio pages during an outage, root cause not found (05, 06) | Runbook 10, step 5 (the first real outage; record any stall) |
| 8 | `PUBLIC_UPSTREAM_TIMEOUT_MS` may need raising for a sleeping Render API (05) | Runbook 4 (variables table); Runbook 10, step 5 |
| 9 | `mediaProxy` sends admin media uploads to `PUBLIC_BACKEND_URL`, falling back to `BACKEND_URL` (05) | Runbook 4: leave `PUBLIC_BACKEND_URL` unset on both environments |
| 10 | Vercel's remote cache handler and expiry were not verified in production; remote entries do not survive a deploy (06) | Runbook 4, step 5 (edit a title, reload within a minute); Runbook 10, step 5 (outage copy, not blank) |
| 11 | Metadata fallback during an outage uses a generic title (06) | Runbook 10, step 5 |
| 12 | The stall fix was verified on Next 16.4.6 only (06) | Compare `package.json` Next version with the Vercel build log |
| 13 | Unbounded in-memory cache entries for arbitrary search and list queries (05, 06) | Runbook 10, step 4 (log lines); no fix in this phase |
| 14 | Remote database: an old `test_postgres` database may exist; check the remote migration history; rotate credentials of the local backend `.env` (11) | Owner action outside the repo; see the note below |
| 15 | CI backend job never ran on GitHub; frontend job has no PostgreSQL service in earlier versions (08, 11) | "What to look for on the first GitHub run" (1b) |
| 16 | `gen:api:check` untested on GitHub (08) | 1b, item 5 |
| 17 | Lighthouse: performance and TBT targets missed on mobile (13, 14) | Lighthouse against the preview (runbook 4, step 4); decision input |
| 18 | Gallery layout shift 0.177 once, not reproduced (14) | Lighthouse on `/gallery` (runbook 4, step 4) |
| 19 | Optimised image delivery with real Cloudinary images not measured (13) | Runbook 4, step 5 (the cover's address has `f_auto`, `q_auto`) |
| 20 | Placeholders only, no owner images (13, 14) | Runbook 4, step 6 (real content) |
| 21 | Open Graph crop of a real cover, and link previews (15, 16) | Runbook 4, step 5 (link preview tools) |
| 22 | The favicon route is not in the build table; `/favicon.ico` 200 checked under `next start` only (15) | Smoke checks `/favicon.ico` (added in this phase) |
| 23 | Sitemap `lastmod` for the page list is the latest site change, not per page (15) | Smoke checks `lastmod` on every entry; the value's meaning is noted, not verified |
| 24 | Feed item links use the canonical URL (15) | Owner decision; no check |
| 25 | IndexNow delivery to a real engine; the `after()` hook in production (16) | Runbook 8, step 5 (log shows 200 or 202; Bing lists the URL) |
| 26 | JSON-LD types with no fixture data: Event, VideoObject, Course, Person credentials, location, email, case study sameAs (16) | Runbook 10, step 1 (Rich Results Test); publish that data to test it |
| 27 | Course provider only when the initiative has a name and description (16) | Same as 26 |
| 28 | `llms-full.txt` size on the real archive, against the 1.5 MB cap (16) | Runbook 10, step 6 |
| 29 | Lighthouse not rerun for the JSON-LD and llms changes (16) | Runbook 4, step 4 |
| 30 | `ANALYTICS_ENABLED` is `False` in `render.yaml` (owner decision) | Owner decision |
| 31 | The free Render plan sleeps and has no pre-deploy command (9a) | Runbook 9 (uptime monitor); migrations in the start command |
| 32 | HSTS preload not enabled (9a, 16) | Runbook 10, step 7 (only after the domain is final) |
| 33 | Local smoke ran with `DEBUG=True` on the API (9a) | Runbook 3 and 6 check the real API over HTTPS |

Item 14 is for the owner: check the remote database yourself (the phase 11 checks) and rotate the local `backend/.env`
credentials if that file still exists on this machine. This phase did not open or change either.

## Commits

Phase 9a (on `restructure/phase-9a-launch-prep`, oldest first): `ddc680f` clean-up · `65cf361` CI · `7735f7d` Render ·
`cf09025` Vercel deploy check · `cf2f229` smoke · `476af09` audit options · `6e69e41` Lighthouse · `e2cc5de` env example
and smoke check · `0a0fd44` runbook · `d8460e6` smoke fixes · `4bd8c11` runbook and smoke additions · `cbf0999` runbook
order · `0d04487` admin links and docs · and this report commit.
