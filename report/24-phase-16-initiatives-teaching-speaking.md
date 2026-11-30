# Phase 16 — Initiatives, teaching and speaking

**Status: PARTIALLY IMPLEMENTED.** Publication-aware models, public pages, protected Studio CRUD and consent-aware video loading are implemented and isolated checks pass. General file attachments and Studio controls for related-record selection remain incomplete.

**Gate: BLOCKED for Phase 16 acceptance and production acceptance.** The owner must approve real content and rights, remaining attachment and relationship controls need implementation, and real-device/accessibility/production verification remains outstanding. Phase 15's previously documented incomplete work remains unchanged.

## Scope completed

- Added profile-scoped `Initiative`, `Programme`, `TeachingResource`, `SpeakingEvent` and `MediaAppearance` models with publication state, descriptions, dates, safe public links, image references, optional approved video/attachment rights and explicitly verified metrics.
- Added separate platform `launch_date` and cohort/event `start_date`/`end_date` fields, plus programme duration, areas and certificates. The editor can enter 18 weeks, nine areas and two certificates **only when the owner supplies and approves the actual programme**. No AiCE record or owner content was seeded, and no student counts or testimonials were invented.
- Added public `/initiatives`, `/teaching`, `/speaking` and `/media` pages with responsive cards, empty states, approved public links, dates, programme sections and reader-initiated video loading. A video iframe is not created before the visitor opts in.
- Added `/admin/professional` with list/create/edit/archive for all five content types, media-library image selection, video and attachment rights checkboxes, verified metric controls, publication fields and separate programme launch/cohort fields.
- Added publication-aware public APIs and protected CRUD with revision checks, transactional image/attachment `MediaUsage` updates, and publication-derived navigation links.

## Incomplete requirements and limitations

- The existing media library accepts images only. Attachments are therefore limited to ready public **image assets**; PDF and other document uploads/attachments are not implemented.
- The backend supports programme-to-initiative and teaching-resource-to-programme relationships, but the Studio form does not expose selectors for these relationships.
- No actual AiCE programme appears until the owner provides and explicitly approves it. The 18-week/nine-area/two-certificate example in tests and screenshots is an isolated synthetic fixture, not production content or an assertion about a real programme.
- Public list responses are limited to 500 entries. The new public professional API is excluded from OpenAPI and therefore does not have generated endpoint types. Client fetch failures are presented as empty public sections.
- No end-to-end browser exercise of Studio CRUD, screen-reader review, real-device testing, live PostgreSQL concurrency, real Cloudinary delivery, real YouTube loading, or production content review was performed.

## Files changed

- Backend: `backend/core/models.py`, `backend/core/professional_views.py` (new), `backend/core/urls.py`, `backend/core/content_views.py`, `backend/core/serializers.py`, `backend/core/migrations/0010_phase16_professional.py` (new), `backend/tests/test_professional.py` (new).
- Frontend: `frontend/app/(public)/initiatives/page.tsx`, `frontend/app/(public)/teaching/page.tsx`, `frontend/app/(public)/speaking/page.tsx`, `frontend/app/(public)/media/page.tsx`, `frontend/app/(admin)/admin/(studio)/professional/page.tsx`, `frontend/components/public/professional-pages.tsx`, `frontend/components/public/consent-video.tsx`, `frontend/components/admin/professional-editor.tsx`, `frontend/lib/public-professional.ts`, `frontend/lib/public-site.ts`, `frontend/lib/schema.generated.ts`, `frontend/components/admin/studio-shell.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/app/globals.css`, `frontend/scripts/capture-professional.mjs`.
- Documentation and evidence: `docs/professional.md`, `docs/api.md`, this report and `report/assets/phase-16/`.

## Migration, dependencies, API and routes

- Migration `core.0010_phase16_professional` creates the five models and profile-scoped slug constraints. It was generated using isolated test settings and applied only to the disposable Django SQLite test database. It was not applied to `backend/db.sqlite3` or live PostgreSQL.
- No dependencies were added or removed.
- Public API: `GET /api/v1/public/professional/{initiatives,programmes,teaching,speaking,media}`.
- Protected API: `GET`/`POST /api/v1/admin/professional/<kind>` and `PATCH`/`DELETE /api/v1/admin/professional/<kind>/<id>`. The allowlisted BFF exposes `/api/studio/professional-<kind>` and its numeric-ID route.
- Pages: `/initiatives`, `/teaching`, `/speaking`, `/media`, `/admin/professional`.
- Environment variable names only: `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `DATABASE_URL`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `PROFESSIONAL_SCREENSHOT_DIR`.

## Security and privacy

- Public lists require a visible parent profile and published site settings and query only approved, due, published content. Unverified metrics and unapproved videos/attachments are omitted. Public image/attachment URLs are derived only from ready public media assets.
- Video IDs must be 11-character YouTube IDs; the frontend constructs only a `youtube-nocookie.com` embed after explicit reader interaction. No arbitrary iframe URL is accepted.
- Public links are validated HTTP(S) URLs without credentials; frontend links are rechecked and use `noopener noreferrer`. Descriptions are rendered as text rather than HTML.
- Admin operations use existing superuser authorization and BFF Origin/CSRF checks; update/archive use expected revisions and row locks. Media references are registered transactionally.
- A public media asset URL remains independently accessible even when the associated record or rights approval is private. Do not use public media visibility for confidential assets.

## Verification evidence

Django commands were run from `backend/` using `config.test_settings` and disposable SQLite. The synthetic test key is not a production credential.

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations core --name phase16_professional` → generated `core.0010_phase16_professional`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` → `No changes detected`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests.test_professional --verbosity 2` → `Ran 2 tests in 0.262s` / `OK` (before the final additional rights assertions).
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` → `Ran 74 tests in 12.326s` / `OK`, including final rights assertions, event date validation, unsafe links, draft isolation, empty sections, approval redaction and synthetic programme fields.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py spectacular --validate --file /tmp/opencode/phase16-schema.json` → completed with no output or warnings. The professional endpoint is intentionally excluded from that schema.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/phase16-schema.json -o lib/schema.generated.ts` → regenerated with `openapi-typescript 7.13.0`.
- From `frontend/`: `npm run lint`, `npm run typecheck`, and `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` → passed; production build generated 45 routes. The cloud name is a synthetic fixture.
- From `frontend/`: `PROFESSIONAL_SCREENSHOT_DIR=../report/assets/phase-16 node scripts/capture-professional.mjs` → `Professional pages, programme dates, responsive layouts, video consent and empty media fixture verified; prior browser regressions passed.` The fixture checked 1440px/390px overflow, separate dates, no iframe before consent and iframe creation after consent.
- From root: `git diff --check` → passed for tracked changes.

## Failures and checks not run

- No Phase 16 verification failures were observed in the commands above. A normal production build without the synthetic cloud name was not separately run for Phase 16; the fixture-configured production build passed.
- Live database migrations, production data, real media delivery, video-provider requests, owner content approval, Studio browser CRUD, full accessibility review and real-device testing were not run. No deployment, live email or credential rotation was performed.

## UX evidence

Synthetic fixtures only: [initiatives desktop](assets/phase-16/initiatives-desktop.png), [teaching mobile](assets/phase-16/teaching-mobile.png), [speaking mobile](assets/phase-16/speaking-mobile.png), [empty media mobile](assets/phase-16/media-empty-mobile.png). The fixture programme values and dates are illustrative, not owner data.

## Owner actions and rollback

- Complete document attachment support and Studio relationship controls, then rerun end-to-end and accessibility verification before accepting the phase. Supply and approve real programme facts, dates, image/video/attachment rights, links and any evidence-backed metrics.
- Confirm a safe development PostgreSQL target before applying migrations; `backend/db.sqlite3` was preserved. Complete real provider, keyboard/screen-reader and device review before production use.
- Revert only Phase 16 changes listed above while preserving unrelated work. No live database rollback is needed as executed; reversing the migration after a future real deployment removes records and requires explicit database-owner approval.
- No commits, pushes, deployments, live email, credential changes or production-data modifications were made.
