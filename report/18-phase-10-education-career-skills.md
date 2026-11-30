# Phase 10 — education, career and skills

**Status: IMPLEMENTED — VERIFICATION PENDING.** The career domain, protected Studio editor, public pages, printable profile, PDF endpoint and credential import are implemented. All isolated Django, BFF and browser checks pass. Live PostgreSQL, real Cloudinary delivery, owner-supplied content and human accessibility/device review remain pending.

**Gate: PASS for implementation and isolated verification; BLOCKED for production acceptance** until the owner confirms a safe migration target, supplies and approves real content, and completes the outstanding platform/accessibility checks.

## Scope

- Added organization, education, experience, skill-group, skill and credential models with precision-aware dates, ongoing roles, confidential experience redaction, verified URLs, optional public media usage, publication/approval/scheduling fields, revision checks and audit events.
- Added private-by-default credential import with explicit JSON validation, dry runs, duplicate skipping and no automatic publication. The 19-credential readiness check uses synthetic data only.
- Built public `/experience`, `/education`, `/skills`, `/certifications` and `/resume` pages, a filterable and accessible certificate viewer, grouped competencies without proficiency percentages, a print-friendly consolidated profile and an optional approved PDF.
- Built Studio CRUD for all six career resources, including overlap warnings, media selection, confidential flags, private notes, soft archive and local-time publication controls. Added a site-settings toggle for résumé/PDF publication.
- No employer, school, role, credential, date or proficiency claim was invented or seeded. No production data, credentials, Git configuration or remote was changed.

## Files changed

- Backend: `backend/config/settings.py`, `backend/core/models.py`, `backend/core/content_services.py`, `backend/core/content_views.py`, `backend/core/serializers.py`, `backend/core/urls.py`, `backend/tests/integration_auth.py`; new `backend/core/career_services.py`, `career_serializers.py`, `career_views.py`, `career_pdf.py`, `backend/core/management/commands/import_credentials.py`, `backend/tests/test_career.py`, `backend/core/migrations/0006_phase10_career.py`.
- Frontend: `frontend/.env.example`, `frontend/app/globals.css`, `frontend/app/sitemap.xml/route.ts`, `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/components/admin/site-settings-panel.tsx`, `frontend/lib/schema.generated.ts`, `frontend/scripts/capture-studio.mjs`; new `frontend/app/(admin)/admin/(studio)/profiles/[id]/career/page.tsx`, five public career pages, `frontend/app/api/resume/[slug]/route.ts`, `frontend/app/api/studio/career/import/route.ts`, `frontend/components/admin/career-editor.tsx`, `frontend/components/public/career-pages.tsx`, `certificate-gallery.tsx`, `print-button.tsx`, `frontend/lib/career.ts`, `public-career.ts`, `frontend/scripts/capture-career.mjs`.
- Docs/report: new `docs/career.md` and `report/18-phase-10-education-career-skills.md`; updated `docs/api.md`, `docs/admin-studio.md`, `docs/public-shell.md` and `docs/identity-cms.md`; isolated fixture screenshots under `report/assets/phase-10/`.
- Dependencies: none added or removed.

## Migrations, APIs and routes

- Migration `core.0006_phase10_career` creates six models plus profile-scoped slug uniqueness and adds `SiteSettings.show_resume`. It was exercised only on disposable SQLite databases. It was **not** applied to a live PostgreSQL database or to `backend/db.sqlite3`.
- Public: `GET /api/v1/public/career/<slug>`, `GET /api/v1/public/resume/<slug>`, `GET /api/v1/public/resume/<slug>/pdf`; the résumé endpoints require `show_resume` plus at least one visible career section.
- Protected: `/api/v1/admin/career/<resource>`, `/api/v1/admin/career/<resource>/<id>` and `/api/v1/admin/career/credentials/import`; same-origin allowlisted `/api/studio/career-*`, `/api/studio/career/import` and `/api/resume/<slug>` BFF routes.
- Public pages: `/experience`, `/education`, `/skills`, `/certifications`, `/resume`. Sitemap entries follow public site settings. Studio entry point: `/admin/profiles/<id>/career`.
- Environment variable names only: `SECRET_KEY`, `DATABASE_URL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`. No values are recorded here.

## Security and privacy

- Backend permissions remain authoritative: active superusers only; the BFF adds exact Origin, CSRF and allowlist checks. Authenticated responses use `private, no-store`; public career responses use `no-store`.
- Public serializers omit owner, revision, private notes, confidential fields, draft/future/archived records and unpublished organizations/skills. A confidential experience is published only as a generic dated placeholder with “Details withheld”; `Ajobabalaje` and private implementation text are verified absent from API, page and PDF output.
- Date validation enforces the selected precision and rejects invalid/backwards dates; ongoing roles cannot carry an end date. Overlap warnings use only stated precision and do not fabricate boundaries.
- Media rendering requires a `ready`, `public` asset; certificate assets must be images. The client additionally constrains image URLs to `res.cloudinary.com` under the configured cloud. Verified URLs appear publicly only for records explicitly marked verified and are URL-scheme validated.
- Skills have names, grouping and optional descriptions only — no proficiency percentages or scores. Archive is a soft deletion; permanent deletion is intentionally unavailable. The PDF is generated from the already-public payload, never from private drafts.

## Verification evidence

All commands were run from the repository root unless a workdir is stated.

- From `backend/`: `PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-test-only venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- From `backend/`: `PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-test-only DJANGO_SETTINGS_MODULE=config.test_settings venv/bin/python manage.py makemigrations --check --dry-run` → `No changes detected`.
- From `backend/`: `PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-test-only DJANGO_SETTINGS_MODULE=config.test_settings venv/bin/python manage.py test tests --settings=config.test_settings -v 1` → `Ran 52 tests ... OK`.
- From `backend/`: `PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-schema-only venv/bin/python manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase10-schema-final.json --settings=config.test_settings` → succeeded with zero errors and zero warnings. An earlier duplicate-precision-enum warning was resolved with one `ENUM_NAME_OVERRIDES` entry.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/phase10-schema-final.json -o lib/schema.generated.ts` → regenerated public types.
- From `frontend/`: `npm run lint`, `npm run typecheck` and `npm run build` → all passed. Production build generated 26 routes, including all five career pages and three new API route groups.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py` → passed. It exercised BFF Origin/CSRF, profile/settings/identity/career publication, confidential redaction, résumé HTML, PDF bytes, 19-entry import validation and logout on disposable data with mocked Cloudinary.
- From `frontend/`: `CAREER_SCREENSHOT_DIR=../report/assets/phase-10 node scripts/capture-career.mjs` → passed partial dates, current roles, grouped skills, certificate filters, redaction, print actions and PDF proxy; captured three fixture screenshots.
- From `frontend/`: `STUDIO_SCREENSHOT_DIR=../report/assets/phase-10 node scripts/capture-studio.mjs` → passed private identity/career editing, unsaved-change guard, responsive overflow checks, network recovery and logout; captured Studio career screenshots.
- From `frontend/`: `node scripts/capture-public.mjs` → passed the public-shell regression (no-JS HTML, links, sitemap, theme, keyboard/focus, offline retry and responsive widths).

## Failures resolved during implementation

- Initial `npm run typecheck` failures (`TS2367`, `TS2322`, `TS18046`, `TS7006`) came from generated `unknown` array/dict types; explicit public serializer field annotations removed them.
- Initial `npm run lint` failures were an unescaped apostrophe in public copy and synchronous `setState` inside a React effect; both were corrected and the final lint run passed.
- Initial schema validation reported two duplicate precision-enum warnings; a single `ENUM_NAME_OVERRIDES` entry made the final generation clean.

## Checks not run

- Live PostgreSQL migration, row-locking/concurrency verification and production-data checks: not run; no confirmed safe development target was supplied.
- Real Cloudinary upload/delivery: not run; tests use mocked media and synthetic URLs only.
- Screen-reader, keyboard-only beyond the scripted dialog/menu checks, and real-device accessibility review: not run.
- Deployment, live email and credential rotation: not run by policy.
- Studio browser smoke exercises the experience tab; the remaining career resource tabs are covered by backend and BFF API tests rather than individual browser captures.
- Permanent deletion is intentionally not implemented, so no such check was run.

## UX evidence

All screenshots use isolated illustrative fixtures, never owner data: [certifications desktop](assets/phase-10/certifications-desktop.png), [experience mobile](assets/phase-10/experience-mobile.png), [résumé desktop](assets/phase-10/resume-desktop.png), [Studio career mobile](assets/phase-10/studio-career-mobile.png) and [Studio career desktop](assets/phase-10/studio-career-desktop.png).

## Owner actions and limitations

- Confirm a safe development PostgreSQL target before applying `core.0006_phase10_career`; row-locking and production-concurrency behavior were not verified. Existing `backend/db.sqlite3` was preserved untouched.
- Supply and explicitly approve all real content, dates, issuers, certificate images and publication times. Enable `show_resume` only when ready. Set the non-secret frontend cloud name so browser-rendered certificates work.
- The generated PDF is a minimal text-only document; browser print offers richer styling but certificate images are not embedded in the PDF. Real Cloudinary delivery, screen-reader testing and real-device testing remain pending.
- Import accepts explicit JSON only (maximum 500 entries) and resolves existing organization/skill slugs; it is not an external provider sync. Studio lists up to 500 entries per profile. Confidential roles are redacted but still publish a generic placeholder; keep a role entirely private if no placeholder should appear.
- The pre-existing credential-exposure warning from earlier phases remains an owner-side warning; no credentials were rotated, revoked or recorded.
- Sitemap and navigation include career routes only when public site settings expose them.

## Rollback

Revert the listed source, documentation, migration and screenshot changes without touching credentials, Git configuration or unrelated phase work. No live database rollback was required as executed. If the migration is later applied to a real database, reversing it removes career records and requires explicit database-owner approval.
