# Phase 17 — Influences and professional services

**Status: IMPLEMENTED — VERIFICATION PENDING.** Approval-gated influence and service models, public pages and Studio CRUD are implemented. Isolated backend, schema, build, integration and browser-fixture checks pass. Real content, production infrastructure and human accessibility/device review remain pending.

**Gate: PASS for Phase 17 implementation and isolated verification; BLOCKED for production acceptance** pending owner approval of actual names, book references, service offerings and enquiry destinations, plus accessibility and production review. Previously reported Phase 15 and Phase 16 limitations remain unchanged.

## Scope

- Added profile-scoped `Influence` and `Service` models with approved name, contribution/description, optional public links, category, display order and publication fields. Influence records include an optional book reference and a private note. Services include an explicit availability flag and enquiry URL.
- Added public `/influences` and `/services` editorial pages, book references and availability-gated service enquiry CTA. No person, book, service, personal detail, endorsement, offering or enquiry address was seeded or invented.
- Added `/admin/editorial` with list/create/edit/archive, approval and scheduling controls, private influence notes, book references, availability and display ordering. Backend updates and archives use expected revisions and row locks.
- Added public and protected endpoints with strict serializers, publication-aware navigation and the existing BFF Origin/CSRF protections. Unavailable services can remain visible, but their enquiry URL and CTA are withheld.

## Files changed

- Backend: `backend/core/models.py`, `backend/core/influences_views.py` (new), `backend/core/urls.py`, `backend/core/content_views.py`, `backend/core/serializers.py`, `backend/core/migrations/0011_phase17_editorial.py` (new), `backend/tests/test_editorial.py` (new).
- Frontend: `frontend/app/(public)/influences/page.tsx`, `frontend/app/(public)/services/page.tsx`, `frontend/app/(admin)/admin/(studio)/editorial/page.tsx`, `frontend/components/public/editorial-pages.tsx`, `frontend/components/admin/editorial-editor.tsx`, `frontend/lib/public-editorial.ts`, `frontend/lib/public-site.ts`, `frontend/lib/schema.generated.ts`, `frontend/components/admin/studio-shell.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/app/globals.css`, `frontend/scripts/capture-editorial.mjs`.
- Documentation/evidence: `docs/influences-services.md`, `docs/api.md`, this report and `report/assets/phase-17/`.

## Migration, dependencies, API and routes

- Migration `core.0011_phase17_editorial` creates the two models with profile-scoped slug constraints. It was generated under isolated test settings and applied only to the disposable Django SQLite test database. It was not applied to `backend/db.sqlite3` or live PostgreSQL.
- No dependencies were added or removed.
- Public backend: `GET /api/v1/public/influences`, `GET /api/v1/public/services`.
- Protected backend: `GET`/`POST /api/v1/admin/editorial/{influences,services}` and `PATCH`/`DELETE /api/v1/admin/editorial/{influences,services}/<id>`. BFF equivalents use `/api/studio/editorial-{influences,services}` and the numeric-ID route.
- Public pages: `/influences`, `/services`; Studio: `/admin/editorial`.
- Environment variable names only: `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `DATABASE_URL`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `INTERNAL_AUTH_SECRET`, `EDITORIAL_SCREENSHOT_DIR`.

## Security and privacy

- Public queries require a published profile and published site settings, and expose only approved, due, published records. `Influence.private_note` is never included in the public serializer. Third-party personal details must remain in private notes unless explicitly approved for publication.
- URLs are validated as HTTP(S), without embedded credentials, through Django field and model validation; frontend links are checked again and use `noopener noreferrer`. The service enquiry link is omitted unless the service is marked available.
- Admin operations use superuser authorization and BFF Origin/CSRF checks. Mutations use optimistic revision checks and database row locks; public and authenticated responses are non-cacheable.
- The interface uses neutral contribution/reference wording and does not assert endorsement. Published offerings, availability and reference claims remain the owner's responsibility.

## Verification evidence

All Django commands ran from `backend/` with isolated settings and disposable SQLite; the shown test key is synthetic. No configured PostgreSQL database was contacted.

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations core --name phase17_editorial` → generated `core.0011_phase17_editorial`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` → `No changes detected`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests.test_editorial --verbosity 2` → `Ran 3 tests in 0.513s` / `OK`. Tests cover unpublished influence/service exclusion, private note redaction, unavailable enquiry URL suppression, approved book and service references, unsafe URLs, unauthorized admin access and revision conflicts.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` → `Ran 77 tests in 18.920s` / `OK`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py spectacular --validate --file /tmp/opencode/phase17-schema.json` → completed with no output or warnings.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/phase17-schema.json -o lib/schema.generated.ts` → regenerated successfully using `openapi-typescript 7.13.0`.
- From `frontend/`: `npm run lint`, `npm run typecheck`, `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` → passed; production build generated 48 routes. The cloud name is a synthetic fixture used by earlier browser regression checks.
- From `frontend/`: `EDITORIAL_SCREENSHOT_DIR=../report/assets/phase-17 node scripts/capture-editorial.mjs` → `Influence and service headings, links and responsive layouts verified; prior browser regressions passed.` The synthetic fixture checked one main H1, book/enquiry links and horizontal overflow at 1440px and 390px.
- From root: `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py` → existing BFF/Studio/publication regression passed.
- From root: `git diff --check` → passed for tracked files.

## Failures and checks not run

- Initial migration generation failed because `extend_schema_field` was not imported in the new serializer. The import was added and migration generation then succeeded.
- No live PostgreSQL migration or row-lock verification, real owner-content approval, screen-reader audit, real-device review, or end-to-end Studio CRUD browser test was run. The automated layout checks are not a complete accessibility audit.
- A production build without the synthetic fixture cloud name was not separately run for this phase; the fixture-configured production build passed. Public lists are limited to 500 records without pagination. No live email or enquiry was sent.

## UX evidence

Synthetic fixtures only: [influences desktop](assets/phase-17/influences-desktop.png), [influences mobile](assets/phase-17/influences-mobile.png), [services desktop](assets/phase-17/services-desktop.png), [services mobile](assets/phase-17/services-mobile.png). No owner names, real books or offerings appear in the fixtures; no Studio screenshot was captured.

## Owner actions and rollback

- Supply and explicitly approve real influence names, contribution descriptions, book references and any third-party personal information. Confirm each service, availability and enquiry URL before publication; do not imply endorsement without evidence.
- Confirm a safe development PostgreSQL target before applying migrations. Complete keyboard/screen-reader and real-device reviews, then validate approved links and content before production acceptance.
- Revert only the Phase 17 files and changes listed above, preserving unrelated work and credentials. No live database rollback is needed as executed. Reversing the migration after future real deployment would remove records and requires explicit database-owner approval.
- No commits, pushes, deployment, credential changes, live email or production-data modification were made.
