# Phase 05 — Cloudinary media library

**Status: PARTIALLY IMPLEMENTED.** Signed uploads, protected media management and isolated tests are implemented. Private remote previews and applied crop transformations are not implemented, and real Cloudinary verification remains pending. Acceptance gate: **not passed**.

## Scope and files

- `backend/core/models.py`: `MediaAsset` and `MediaUsage` store provider ID, type, dimensions, format, normalized size, alt/caption/credit, visibility, original-input checksum, focal point, upload state and references.
- `backend/core/media_services.py`: active-superuser enforcement; actual image decoding and re-encoding; filename-independent generated IDs; signed Cloudinary upload; private authenticated delivery; public URL generation; duplicate handling; retry of failed reservations; protected deletion and provider-error handling.
- `backend/core/media_views.py` and `backend/core/urls.py`: internal-only superuser media list/upload/delete endpoints.
- `backend/core/management/commands/cleanup_media_orphans.py`: dry-run by default for old unreferenced failed/pending records; ready assets require explicit opt-in and provider deletion requires execution, confirmation and an active superuser actor.
- `frontend/lib/media-proxy.ts`, `frontend/app/api/media/route.ts`, `frontend/app/api/media/[id]/route.ts`: bounded, allowlisted, uncached server-only forwarding; mutations require Origin and CSRF validation.
- `frontend/components/admin/media-library.tsx`, `frontend/app/admin/dashboard/page.tsx`, `frontend/next.config.ts`, `frontend/.env.example`: dashboard dialog with upload progress, local preview, focal-point controls, alt/caption/credit, visibility, filters, retry, optional picker callback and reference-aware delete. Next image hosts/paths are constrained to the configured Cloudinary cloud.
- Added `backend/tests/test_media.py`, extended `backend/tests/integration_auth.py`, added `docs/media-library.md` and updated `docs/api.md`.
- Added `cloudinary>=1.47,<2` and `Pillow>=12.3,<13`; installed versions 1.47.0 and 12.3.0. No existing framework upgrades. No screenshots or interactive responsive visual review.

## Migrations, routes and environment names

- `core.0004_mediaasset_mediausage_and_more` was generated and applied only to disposable SQLite test databases. No PostgreSQL connection or migration occurred; `backend/db.sqlite3` was not opened or modified.
- Private Django `GET/POST /api/v1/admin/media` and `DELETE /api/v1/admin/media/<id>`; same-origin Next `GET/POST /api/media` and `DELETE /api/media/<id>`. No public media upload endpoint.
- Existing provider names used: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. The frontend server also needs the non-secret `CLOUDINARY_CLOUD_NAME` to constrain `next/image`; its cloud name is embedded as `NEXT_PUBLIC_MEDIA_CLOUD_NAME`. Existing auth/connection names remain unchanged. No credential values included or existing `.env` files modified.

## Verification

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **35 passed** in an isolated SQLite test database. Media tests mock provider success/failure, validate EXIF removal, private/public delivery types, SVG/invalid/oversized/dimension rejection, duplicate handling, failure retry, reference-protected deletion, provider-delete failure, successful mocked deletion, authorization, and cleanup dry-run.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed, no changes.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase05-schema.json`: passed; private media endpoints are not published in the public schema.
- From `frontend/`, `npm run lint`, `npm run typecheck`, and `npm run build` passed. The first lint run found a React effect-state issue; it was fixed and lint rerun successfully.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py`: passed using isolated local Next/Django servers and mocked Cloudinary, including CSRF rejection and authenticated media upload/list/delete.
- A real Cloudinary upload/delete smoke test was **not run**: no explicit owner approval for a disposable provider asset was supplied. No external asset was uploaded or deleted.

## Limitations, security and manual actions

- Cloudinary authenticated-delivery account settings, signed upload behavior, public URL behavior, invalidation, and real provider deletion need an owner-approved disposable smoke test before relying on this integration.
- Private existing assets expose metadata only in the picker; remote private-image preview is not implemented. Focal point is stored and used in the local preview, but no actual crop/transformation is applied. The dialog's progress measures browser-to-BFF transfer.
- Public assets are accessible immediately by URL, independent of a content item's draft status. Every future content attachment must register a `MediaUsage`; unregistered external references cannot be protected from deletion.
- Failed/pending uploads retain provider IDs for explicit cleanup. External/manual provider assets or unexpected provider IDs cannot be discovered automatically. Cleanup is dry-run by default; destructive execution must be explicitly approved.
- Configure the non-secret frontend cloud name, confirm a safe development PostgreSQL target and apply migrations only there. Existing Phase 03 deployment and rate-limit warnings remain.

## Rollback

Revert the listed source, documentation, example and dependency changes without touching actual credentials or unrelated work. No live database rollback is needed as executed. If the migration is later applied to a real database, reversing it removes media records and requires explicit database-owner approval; provider assets require separate, explicitly authorized cleanup.
