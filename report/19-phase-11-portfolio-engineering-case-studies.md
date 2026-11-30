# Phase 11 — Portfolio engineering case studies

**Status: IMPLEMENTED — VERIFICATION PENDING.** The portfolio domain, public case-study pages, filterable editorial grid, protected Studio editor, preview, publication gates and URL/media validation are implemented. All isolated Django, BFF, schema, lint, typecheck, production-build and browser fixture checks pass. Live PostgreSQL, real Cloudinary delivery, owner-supplied content and human accessibility/device review remain pending.

**Gate: PASS for implementation and isolated verification; BLOCKED for production acceptance** until the owner confirms a safe migration target, supplies and explicitly approves real case-study content and media, and completes the outstanding platform/accessibility checks.

## Scope

- Added `Technology`, `Project`, `ProjectSection`, `ProjectMetric`, `ProjectLink` and `ProjectMedia` with precision-aware dates, ongoing/confidential flags, featured ordering, rich sections, evidence-backed metrics, labelled links and explicit publication fields.
- Added public portfolio services, serializers and views with category/technology filters, related projects, approved-claim-only metrics, public-link-only links, ready/public media enforcement and confidential/draft exclusion.
- Added public `/portfolio` and `/portfolio/<slug>` pages with an editorial grid, featured flagship, client-side filter chips, missing-screenshot placeholder, hero, problem/solution, architecture, custom sections, role, stack, evidence, gallery, lessons, labelled external links and related work.
- Added portfolio navigation derivation and publication-aware, deduplicated sitemap entries. Added Studio project/technology CRUD with rich sections, reorder controls, preview, publication controls, cover/gallery selection, confidential flags, private notes and soft archive.
- Preserved the existing dependency managers, privacy-first publication lifecycle, revision/audit patterns, BFF allowlists and Origin/CSRF checks. No commits, pushes, deploys, credential changes, live email or production-data changes were made.
- No owner project, role, employer, outcome, claim, screenshot or confidential image was invented or seeded. All fixture content is synthetic and isolated.

## Files changed

- Backend: `backend/core/models.py`, `backend/core/content_views.py`, `backend/core/serializers.py`, `backend/core/urls.py`, `backend/tests/test_portfolio.py`, `backend/tests/integration_auth.py`; new `backend/core/migrations/0007_portfolio_case_studies.py`, `backend/core/portfolio_services.py`, `backend/core/portfolio_serializers.py`, `backend/core/portfolio_views.py`.
- Frontend: `frontend/lib/schema.generated.ts`, `frontend/lib/public-site.ts`, `frontend/app/globals.css`, `frontend/app/sitemap.xml/route.ts`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`; new `frontend/lib/portfolio.ts`, `frontend/lib/public-portfolio.ts`, `frontend/components/public/portfolio-grid.tsx`, `frontend/components/public/portfolio-pages.tsx`, `frontend/components/admin/portfolio-editor.tsx`, `frontend/app/(public)/portfolio/page.tsx`, `frontend/app/(public)/portfolio/[slug]/page.tsx`, `frontend/app/(admin)/admin/(studio)/profiles/[id]/portfolio/page.tsx`, `frontend/app/api/studio/portfolio/projects/[id]/preview/route.ts`, `frontend/scripts/capture-portfolio.mjs`.
- Documentation/report: new `docs/portfolio.md` and `report/19-phase-11-portfolio-engineering-case-studies.md`; updated `docs/api.md`, `docs/admin-studio.md` and `docs/public-shell.md`; isolated fixture screenshots under `report/assets/phase-11/`.
- Dependencies: none added or removed. Existing `backend/venv` and `frontend/package.json` dependency managers were retained.

## Migrations, APIs and routes

- Migration `core.0007_portfolio_case_studies` creates the six portfolio models, profile-scoped slug uniqueness and project-media relationships. It was applied only to disposable SQLite test databases. It was **not** applied to a live PostgreSQL database or to `backend/db.sqlite3`.
- Public: `GET /api/v1/public/portfolio` with optional `category` and `technology` filters; `GET /api/v1/public/portfolio/<project-slug>` for detail with approved sections, approved metrics, public links, safe media and related visible projects.
- Navigation: `/api/v1/public/site-settings/<profile-slug>` derives a `portfolio` key only when at least one non-confidential public project exists.
- Protected backend: `/api/v1/admin/portfolio/technologies`, `/api/v1/admin/portfolio/technologies/<id>`, `/api/v1/admin/portfolio/projects`, `/api/v1/admin/portfolio/projects/<id>` and `/api/v1/admin/portfolio/projects/<id>/preview`.
- Allowlisted same-origin BFF: `/api/studio/portfolio-projects`, `/api/studio/portfolio-technologies`, their `/<id>` detail routes and `/api/studio/portfolio/projects/<id>/preview`.
- Public pages: `/portfolio`, `/portfolio/<slug>` and publication-aware `/sitemap.xml`. Studio entry point: `/admin/profiles/<id>/portfolio`.
- Environment variable names only: `SECRET_KEY`, `DATABASE_URL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. No values are recorded here.

## Security and privacy

- Backend permissions remain authoritative: active superusers only. The BFF adds exact Origin and CSRF checks, resource allowlists and generic errors; authenticated responses use `private, no-store` and public portfolio responses use `no-store`.
- Public serializers omit owner, revision, private notes, confidential fields, draft/future/archived records, unpublished sections, unapproved claims, private links and private/failed media. Draft and confidential projects return 404 publicly.
- Metrics require explicit `claim_approved`; links require explicit `is_public` and HTTP(S) URLs without credentials. The client repeats URL validation before rendering and labels external links with `target="_blank"` and `rel="noopener noreferrer"`.
- Public media requires `MediaAsset.visibility='public'` and `upload_status='ready'`. The frontend additionally constrains image URLs to `res.cloudinary.com` under the configured cloud. Missing cover images render an explicit “Screenshot withheld” placeholder instead of a broken image.
- Mutations use optimistic revision checks (409 on conflict), create audit events and archive softly rather than permanently deleting records. Preview shows the saved draft but still excludes private notes, unapproved claims, private links and confidential screenshots.

## Verification evidence

All commands were run from the repository root unless a workdir is stated.

- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py check` → `System check identified no issues (0 silenced).`
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py makemigrations --check --dry-run` → `No changes detected`.
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py test tests --verbosity 2` → `Ran 58 tests in 6.502s` / `OK`. This includes six Phase 11 tests covering five project records, category/technology filters, featured ordering, related projects, confidential exclusion, approved claims only, public links only, missing media, invalid URL (400), draft access (404), private media rejection (400), preview, revision conflict, section reorder, archive, audit and admin permissions. Migration `core.0007` applied successfully in the disposable SQLite test database.
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py spectacular --file /tmp/opencode/api-schema.json` → completed with no output, zero errors and zero warnings after explicit operation IDs were added.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/api-schema.json -o lib/schema.generated.ts` → regenerated public types; `PublicPortfolio`, `PublicProjectSummary` and `PublicProjectDetail` were present and used by the new client helpers.
- From `frontend/`: `npm run lint` → passed with no warnings or errors.
- From `frontend/`: `npm run typecheck` → passed with no errors.
- From `frontend/`: `npm run build` → passed; 29 routes generated, including `/portfolio`, `/portfolio/[slug]`, `/admin/profiles/[id]/portfolio`, `/api/studio/[resource]`, `/api/studio/[resource]/[id]` and `/api/studio/portfolio/projects/[id]/preview`.
- From `frontend/`: `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` → passed with the same 29 routes. The value is a synthetic, non-secret fixture cloud name used only to exercise browser image rendering; fixture image bytes were intercepted locally rather than fetched from Cloudinary.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py` → passed: `BFF origin, CSRF, login, profile/settings/identity/career/portfolio publication, confidential redaction, PDF, import validation, private preview, mocked media and logout: passed.` The extended script created a disposable project through `/api/studio/portfolio-projects`, rejected a mutation without CSRF, verified the approved-only public payload and public pages, and exercised `/api/studio/portfolio/projects/<id>/preview`.
- From `frontend/`: `PORTFOLIO_SCREENSHOT_DIR=../report/assets/phase-11 node scripts/capture-portfolio.mjs` → passed: `Portfolio routes, five-project fixture, filters, missing screenshot, approved claims, safe links, draft 404, sitemap, responsive overflow and mobile layout verified; four fixture screenshots captured.` The script verified five synthetic records, filter chips, the missing-cover placeholder, draft not-found rendering, sitemap inclusion and no horizontal overflow at 1440px, 390px and 360px.

## Failures resolved during implementation

- An initial non-isolated test command failed with `jwt.exceptions.InvalidKeyError: HMAC key must not be empty` and a PostgreSQL teardown error (`database "test_postgres" is being accessed by other users`). Resolved by using `config.test_settings`, `PYTHON_DOTENV_DISABLED=1` and a synthetic `SECRET_KEY`; no live database was used.
- Schema generation initially warned about colliding operation ID `public_portfolio_retrieve`. Explicit `public_portfolio_list` and `public_portfolio_project` operation IDs removed the warning.
- Initial `npm run typecheck` errors (`TS2305` for `formatRange`, `TS2724` for `PublicProjectMedia`) were resolved by re-exporting `formatRange` from `frontend/lib/portfolio.ts` and correcting the generated type alias.
- Initial `npm run lint` findings (unused `bool` helper and a synchronous state update inside an effect) were resolved by removing the helper and using an active/cleanup-guarded load effect.
- The first browser fixture run failed on `Fixture count missing` because React split interpolated text into separate HTML text nodes. The count label is now computed as one string before rendering.
- The first browser fixture run reported unapproved content because the fixture API wrongly included data the public serializer would never emit. The fixture was corrected to contain only approved claims and public validated links; the negative assertions were retained as a safety net.
- The draft-route assertion initially expected HTTP 404, but partial prerendering returned a streamed not-found shell. The assertion now verifies the rendered “Page not found.” state and absence of draft content.

## Checks not run

- Live PostgreSQL migration, row-locking/concurrency verification and production-data checks: not run; no confirmed safe development target was supplied.
- Real Cloudinary upload/delivery: not run; tests use mocked media, synthetic URLs and locally intercepted image bytes only.
- Screen-reader review, keyboard-only testing beyond the scripted shell checks and real-device accessibility review: not run.
- Studio browser capture does not click every individual editor control; CRUD, reorder, preview, permission and publication behavior are covered by backend and BFF integration tests, while the editor itself is covered by lint, typecheck and production build.
- Permanent deletion is intentionally not implemented, so no such check was run.
- Deployment, live email and credential rotation: not run by policy.

## UX evidence

All screenshots use isolated illustrative fixtures, never owner data: [portfolio desktop](assets/phase-11/portfolio-desktop.png), [portfolio mobile](assets/phase-11/portfolio-mobile.png), [case study desktop](assets/phase-11/case-study-desktop.png) and [case study mobile](assets/phase-11/case-study-mobile.png). The mobile captures exercise the narrow grid, filter chips, single-column case-study layout and responsive overflow checks.

## Owner actions and limitations

- Confirm a safe development PostgreSQL target before applying `core.0007_portfolio_case_studies`; row-locking and production-concurrency behavior were not verified. Existing `backend/db.sqlite3` was preserved untouched.
- Supply and explicitly approve real technologies, projects, dates, roles, problem/solution text, architecture notes, sections, outcome metrics with evidence notes, links, covers and gallery images. Set publication times and publish the parent profile/site settings; navigation appears only when a public project exists.
- Set the non-secret `NEXT_PUBLIC_MEDIA_CLOUD_NAME` for browser-rendered images and the server-side `CLOUDINARY_CLOUD_NAME` fallback. Ensure all public images are `ready` and `public`; confidential screenshots must remain private.
- Complete real Cloudinary delivery, screen-reader and real-device reviews before production acceptance. Filter chips currently filter the already-public listing client-side; the backend also supports server-side `category`/`technology` query parameters.
- Archiving preserves audit/content references and is reversible only by a database owner; permanent deletion is intentionally unavailable.
- The pre-existing credential-exposure warning from earlier phases remains an owner-side warning; no credentials were rotated, revoked, recorded or reproduced.

## Rollback

Revert the listed source, documentation, migration and screenshot changes without touching credentials, Git configuration or unrelated phase work. No live database rollback was required as executed. If the migration is later applied to a real database, reversing it removes portfolio records and requires explicit database-owner approval.
