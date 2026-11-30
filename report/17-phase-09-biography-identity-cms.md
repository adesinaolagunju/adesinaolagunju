# Phase 09 — biography, philosophy and identity CMS

**Status: IMPLEMENTED — VERIFICATION PENDING.** The identity domain, protected Studio forms, public pages and isolated tests are implemented. Live PostgreSQL, real Cloudinary portrait delivery and comprehensive accessibility verification remain pending; the acceptance gate is not fully passed.

## Scope and files

- `backend/core/models.py`, `identity_views.py`, `content_views.py`, and `urls.py`: private-by-default identity sections for chapters, acknowledgements, values, mission, vision, philosophy and milestones; partial-date validation and ordering; explicit public serializers; superuser-only create/read/update/archive/reorder; metadata audit and revision checks. Source notes are private.
- Profile publication controls and site-settings management were added through protected services and forms. Portrait selection uses existing media assets, accepts only ready public images, and records a protected usage reference.
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx`, profile detail page, `frontend/components/admin/site-settings-panel.tsx`, and `frontend/lib/dates.ts`: section editor, private source notes, publication/approval controls, precision-aware dates, archive confirmation, chapter reordering, settings and portrait selection.
- `frontend/components/public/identity-page.tsx`, `frontend/lib/public-identity.ts`, and public routes: `/about`, `/my-story`, `/journey`, `/philosophy`, `/vision`, and `/profile`, with editorial portrait, chapter navigation, accessible timeline and shareable anchors. Sitemap includes applicable published sections.
- Extended allowlisted Studio BFF routes and client for identity, settings, portrait and soft-archive operations. Added `backend/tests/test_identity.py`, extended integration/browser fixture tests, regenerated `frontend/lib/schema.generated.ts`, added `docs/identity-cms.md` and updated related documentation.
- No dependencies or credential/environment names added. No production identity, dates, portrait or family details were created.

## Migrations, routes and environment

- Added `core.0005_identitysection`; applied only to disposable SQLite test databases. No configured PostgreSQL database was connected to or migrated; existing `backend/db.sqlite3` was not opened or modified.
- Public Django `GET /api/v1/public/identity/<slug>`; protected `/api/v1/admin/identity`, `/api/v1/admin/identity/<id>`, `/api/v1/admin/identity/reorder`, `/api/v1/admin/profiles/<id>/settings`, and `/api/v1/admin/profiles/<id>/portrait`. Mutations use the allowlisted `/api/studio/` BFF and existing Origin/CSRF controls.
- Existing `SITE_PROFILE_SLUG`, `BACKEND_URL`, `CLOUDINARY_CLOUD_NAME`, `SECRET_KEY`, `JWT_SIGNING_KEY`, and `INTERNAL_AUTH_SECRET` remain relevant; no values recorded.

## Verification

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **44 passed** in disposable SQLite. Tests cover private-by-default sections, private source-note exclusion, draft/future/archive filtering, partial-date chronology, invalid dates, reorder/conflict/archive, and revisioned settings/portrait updates.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase09-schema-final.json`: passed; `npx openapi-typescript /tmp/opencode/phase09-schema-final.json -o lib/schema.generated.ts` regenerated public types.
- From `frontend/`: `npm run lint`, `npm run typecheck`, and `npm run build` passed. One earlier typecheck invocation had an incorrect working-directory path and did not run; it was rerun successfully with the correct path.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py`: passed using disposable local data and mocked Cloudinary. It publishes a test profile, settings and year-precision milestone through the BFF, then verifies the public response retains missing month/day and excludes the private source note.
- `STUDIO_SCREENSHOT_DIR=../report/assets/phase-09 node scripts/capture-studio.mjs`: passed with a local fixture backend, including mobile identity editing and private-by-default behavior. `node scripts/capture-identity.mjs`: passed server-rendered chapter-anchor and partial-date timeline checks and captured fixture screenshots.
- `node scripts/capture-public.mjs` also passed the public-shell regression test. The regression scripts refreshed their earlier phase-07/08 fixture screenshots; these contain no owner data.

## UX evidence

Screenshots use illustrative isolated fixtures only: [mobile journey](assets/phase-09/journey-mobile.png), [desktop story](assets/phase-09/story-desktop.png), and [mobile identity editor](assets/phase-09/studio-identity-mobile.png).

## Limitations and owner actions

- Confirm a safe development PostgreSQL target before applying migrations; PostgreSQL row-locking and production data behavior were not verified. Owner supplies and approves actual content and dates; none are inferred.
- Private or draft sections remain hidden unless explicitly made shareable and approved/published with a due publication time. Profile and site settings must also be public. Admin archive is a soft deletion; permanent deletion is not provided.
- The editor lists up to 500 sections per profile; reorder requires the complete chapter list. Partial dates use a documented deterministic display order within the same year, not fabricated exact dates.
- Public portrait rendering requires the frontend's non-secret Cloudinary cloud name and a ready public asset. Real Cloudinary delivery is still unverified. Screen-reader and real-device testing remain pending.

## Rollback

Revert the listed source, documentation and route changes without disturbing credentials or unrelated work. No live database rollback is required as executed. If the migration is later applied to a real database, reversing it removes identity records and requires explicit database-owner approval.
