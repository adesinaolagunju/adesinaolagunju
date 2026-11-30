# Phase 08 — Admin Studio shell and dashboard

**Status: PARTIALLY IMPLEMENTED.** The protected Studio, real overview, profile create/list/detail/update workflow and isolated checks are in place. Permanent delete is not implemented; archiving is offered instead to preserve existing content and audit references. Live PostgreSQL and full accessibility verification remain pending, so the acceptance gate is not fully passed.

## Scope and files

- `backend/core/content_views.py` and `urls.py`: protected overview with actual profile/settings/social-link counts by stored status, actual media count, recent profile changes and content-audit events; protected paginated, filtered profile list and draft creation. Existing revision-checked profile detail/update retained.
- `frontend/lib/studio-proxy.ts`, `studio-client.ts` and `frontend/app/api/studio/`: allowlisted, uncached server-only BFF operations with existing superuser session, Origin/CSRF checks on mutations, generic errors and one refresh attempt.
- `frontend/components/admin/studio-shell.tsx`, `crud.tsx`, and `frontend/app/(admin)/admin/(studio)/`: responsive Studio shell, collapsible sidebar, mobile menu, navigation search/Enter command, account controls, media access, overview, profile list/create/detail/edit, pagination, filters, toasts, validation, unsaved-change warnings and archive confirmation. Moved the dashboard into the Studio route group without changing its URL.
- `frontend/app/api/admin/[action]/route.ts`: corrected an existing error mapping so an upstream server failure produces a retryable service error instead of incorrectly appearing as an expired session.
- Added `backend/tests/test_studio.py`, extended `backend/tests/integration_auth.py`, added `frontend/scripts/capture-studio.mjs`, updated `frontend/app/globals.css`, `docs/api.md`, and added `docs/admin-studio.md`.
- No dependencies, environment names, models or migrations changed. Existing SQLite and configured PostgreSQL databases were not accessed or modified.

## API and routes

- Protected Django `GET /api/v1/admin/overview`, `GET/POST /api/v1/admin/profiles`, and existing `GET/PATCH /api/v1/admin/profiles/<id>`. Same-origin BFF routes `/api/studio/overview`, `/api/studio/profiles`, and `/api/studio/profiles/<id>` forward only these operations.
- Studio pages `/admin/dashboard`, `/admin/profiles`, and `/admin/profiles/<id>`. Existing auth, preview and media routes remain. Backend authorization is enforced independently of the UI.
- Existing environment names include `SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `DATABASE_URL`, `BACKEND_URL` and `NEXT_PUBLIC_SITE_URL`; no new names or values.

## Verification

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **39 passed**, using disposable SQLite. Includes actual overview counts/audit data, protected access, profile filters, pagination, creation and conflicts.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase08-schema.json`: passed; internal Studio endpoints are excluded from the public schema.
- From `frontend/`, `npm run lint`, `npm run typecheck` and `npm run build`: passed. The first lint run found two effect patterns and a later run reported one test-script warning; these were corrected.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py`: passed against local Django/Next and disposable SQLite, testing unauthenticated overview denial, CSRF rejection, real counts, profile creation/update/stale-revision conflict, and existing auth/media regressions.
- `node scripts/capture-studio.mjs` from `frontend/`: passed with isolated fixture backend and headless Chrome. Covered direct unauthenticated navigation, mobile profile navigation, create/edit, unsaved-navigation cancellation, menu Escape/focus restoration, no horizontal overflow at 360/390/768/1024/1440px, network failure/retry and logout. Fixture data is not production data.
- The first browser run exposed the existing outage-to-401 mapping issue; it was corrected and the test passed on rerun.

## UX evidence

[Mobile Studio](assets/phase-08/studio-mobile.png) · [Desktop Studio](assets/phase-08/studio-desktop.png). Screenshots contain isolated test fixtures only.

## Limitations and owner actions

- Permanent profile deletion is not provided; archive requires confirmation. Approval and publication scheduling do not have Studio controls yet. Existing status counts describe editorial status, not necessarily publicly visible content.
- Unsaved-change warnings cover unload and in-app links/sign-out; browser history and all programmatic navigation are not comprehensively intercepted.
- Live PostgreSQL counts/locking, real-provider behavior, screen-reader and real-device testing are pending. Existing production rate-limiting and deployment warnings remain. No production content or users were created.

## Rollback

Revert the listed source, documentation and dashboard route-group move without disturbing unrelated work or credentials. No live database rollback is required. If users subsequently create or archive real content, reversing those content changes requires their explicit approval.
