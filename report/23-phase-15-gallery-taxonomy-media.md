# Phase 15 — Gallery taxonomy and media management

**Status: PARTIALLY IMPLEMENTED.** Gallery models, publication-filtered APIs, public gallery pages, basic Studio management and isolated backend/browser checks are implemented. The requested multi-file upload and several Studio metadata/taxonomy controls are not complete.

**Gate: BLOCKED for Phase 15 acceptance and production acceptance.** The isolated checks listed below pass, but the remaining functional requirements and human/device verification must be completed before this phase can be accepted.

## Scope completed

- Added profile-scoped `GalleryEntry`, `Album`, `GalleryCategory` and `GalleryTag` models with title, slug, caption, story, precision-aware date, location, credit, consent, alt text, featured flag and ordering. Missing dates are supported without inventing date components.
- Added public list/detail endpoints with category, album and year filtering. Public entries require a published parent profile and site settings, approved/due publication, explicit consent and a ready public image. Public taxonomy values are filtered to published terms.
- Added protected entry creation/update/archive, taxonomy create/update, transactional batch creation from existing asset IDs, reorder and explicitly confirmed bulk publish. Reorder and publish lock selected entries and require expected revisions. Gallery entries register `MediaUsage`, preventing referenced-media deletion through the existing media service.
- Added `/gallery`, `/gallery/<slug>` and basic `/admin/gallery` pages. The public grid is responsive, opens a native modal lightbox with keyboard and swipe handlers, and supplies a detail story and copy-link action. Studio offers single-image media-library selection/upload, draft entry creation, basic editing, list ordering, selection and confirmed bulk publishing, plus draft taxonomy creation and publication.
- Gallery navigation is exposed when at least one gallery entry is public. Existing upload normalisation strips EXIF and other metadata before upload.

## Incomplete requirements

- Multi-file upload with per-item metadata is not implemented. The protected batch-create API accepts multiple **already-uploaded** assets, but the Studio supports one upload at a time through the existing media library.
- The Studio does not yet provide date-precision fields or album/category/tag assignment controls for entries, taxonomy renaming/editing controls, or a grid/list toggle. The backend accepts these fields and taxonomy updates. There is no Studio archive control for entries despite the protected archive endpoint.
- No comprehensive browser test for multiple-image arrow/swipe navigation, complete tab-cycle focus trapping, consent workflow, Studio editing, bulk publish, or performance benchmarking was run. The single-image browser fixture checks one Tab stays inside the native modal and Escape closes it; this is not a complete accessibility audit.
- No real Cloudinary delivery, live PostgreSQL migration/concurrency test, real-device testing, screen-reader audit or owner content review was performed. Public list responses are limited to 500 entries without pagination.

## Files changed

- Backend: `backend/core/models.py`, `backend/core/gallery_views.py` (new), `backend/core/urls.py`, `backend/core/content_views.py`, `backend/core/migrations/0009_phase15_gallery.py` (new), `backend/tests/test_gallery.py` (new).
- Frontend: `frontend/app/(public)/gallery/page.tsx`, `frontend/app/(public)/gallery/[slug]/page.tsx`, `frontend/app/(admin)/admin/(studio)/gallery/page.tsx`, `frontend/components/public/gallery-grid.tsx`, `frontend/components/admin/gallery-editor.tsx`, `frontend/lib/public-gallery.ts`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/components/admin/studio-shell.tsx`, `frontend/app/globals.css`, `frontend/lib/schema.generated.ts`, `frontend/scripts/capture-gallery.mjs`.
- Documentation and evidence: `docs/gallery.md`, `docs/api.md`, this report and `report/assets/phase-15/`.

## Migration, dependencies and routes

- Migration `core.0009_phase15_gallery` creates four gallery models and profile-scoped slug constraints. It was generated with `makemigrations core --name phase15_gallery` and applied only to Django's disposable in-memory SQLite test database. It was not applied to `backend/db.sqlite3` or a live PostgreSQL database.
- No dependencies were added or removed.
- Public backend: `GET /api/v1/public/gallery` and `GET /api/v1/public/gallery/<slug>`.
- Protected backend: `/api/v1/admin/gallery/entries`, `/entries/<id>`, `/albums`, `/categories`, `/tags`, taxonomy `/<id>`, `/batch/create`, `/batch/reorder`, `/batch/publish`. Allowlisted BFF resource names are `gallery-entries`, `gallery-albums`, `gallery-categories`, `gallery-tags`, `gallery-create`, `gallery-reorder` and `gallery-publish`.
- Pages: `/gallery`, `/gallery/<slug>`, `/admin/gallery`.
- Environment variable names only: `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `DATABASE_URL`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GALLERY_SCREENSHOT_DIR`.

## Security and privacy

- Protected endpoints use the existing superuser authorization and BFF Origin/CSRF checks. Entry changes validate same-profile taxonomy and existing ready image assets; publication additionally requires consent and a public asset.
- Public gallery queries filter publication state and ready/public media; serializers omit owner and revision. Public taxonomy serializers omit unpublished taxonomy values. The existing media service normalises image pixels into a fresh image, removing EXIF and other metadata, and blocks deletion when `MediaUsage` exists.
- **Important:** a media asset uploaded with public visibility has an independently accessible provider URL, even when its gallery entry is draft or unconsented. Keep sensitive assets private and do not rely on gallery status to conceal a public media URL.
- Batch database mutations use atomic transactions and row locks with revision checks. Real PostgreSQL concurrency behavior was not verified.

## Verification evidence

All Django commands below ran from `backend/` using disposable SQLite and synthetic test settings; no configured production database was contacted.

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations core --name phase15_gallery` → generated `core.0009_phase15_gallery`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` → `No changes detected`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests.test_gallery --verbosity 2` → `Ran 3 tests in 0.258s` / `OK`. This checked EXIF stripping, absent date, album filter, draft detail 404, asset usage/deletion protection, confirmation, revision conflict and private asset publication rejection.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` → `Ran 72 tests in 19.339s` / `OK`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py spectacular --validate --file /tmp/opencode/phase15-schema.json` → completed with no output or warnings.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/phase15-schema.json -o lib/schema.generated.ts` → regenerated successfully using `openapi-typescript 7.13.0`.
- From `frontend/`: `npm run lint`, `npm run typecheck`, `npm run build` → all passed. Build generated 40 routes including the public gallery and Studio page.
- From `frontend/`: `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` → passed using a synthetic fixture cloud name for the browser image allowlist.
- From `frontend/`: `GALLERY_SCREENSHOT_DIR=../report/assets/phase-15 node scripts/capture-gallery.mjs` → `Gallery fixture responsive pages, lightbox focus and Escape verified; writing and article regression passed.` The fixture checks 1440px/390px horizontal overflow, modal open, one Tab focus position, Escape and detail story, using intercepted synthetic image bytes. This is not a mobile performance benchmark.
- From root: `git diff --check` → passed for tracked files.

## Failures and warnings

- Initial migration generation failed with `NameError: extend_schema_field is not defined`; importing the annotation fixed it, and migration generation succeeded.
- Initial gallery browser capture failed because the image allowlist cloud name was absent from the frontend build. Rebuilding with the synthetic fixture cloud name made the locally intercepted fixture image available and the capture passed.
- Actual uploads, provider delivery, live row-lock semantics, complete focus cycling and multi-image swipe, performance metrics and manual accessibility review were not run. No deployed or live data was modified.

## UX evidence

Synthetic fixtures only: [gallery desktop](assets/phase-15/gallery-desktop.png), [gallery mobile](assets/phase-15/gallery-mobile.png), and [detail mobile](assets/phase-15/gallery-detail-mobile.png). The black placeholder represents locally intercepted test image bytes, not an owner photograph. No Studio gallery screenshot was captured.

## Owner actions and rollback

- Do not treat Phase 15 as accepted until the incomplete Studio functionality and remaining verification above are completed. Supply only explicitly approved images, consent, credit and metadata. Confirm a safe PostgreSQL target before any migration; complete real provider, accessibility, responsive-device and performance reviews.
- Revert only the Phase 15 source, migration, generated types, documentation and screenshots listed above; preserve unrelated changes and credentials. The migration was not applied to a live database. Reversing it after a future real deployment would remove gallery records and requires explicit database-owner approval.
- No commit, push, deployment, credential rotation, live email or production-data change was made.
