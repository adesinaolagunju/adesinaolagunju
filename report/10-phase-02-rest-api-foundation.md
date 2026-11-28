# Phase 02 — REST API foundation and integration

**Status: IMPLEMENTED — VERIFICATION PENDING.** The API foundation and isolated local integration are implemented and tested. Live PostgreSQL readiness and database-backed migration verification remain pending. The acceptance gate is not fully passed.

## Scope and files

- Added `backend/core/` with liveness/readiness views, DRF serializers, explicit public-read-only and superuser permission classes, API errors, request IDs and versioned route namespaces.
- Updated `backend/config/settings.py` and `backend/config/urls.py` for DRF, OpenAPI, pagination and URL routing. Django admin is available only when `DEBUG=True`; production omits its route.
- Added `frontend/lib/api.ts`, generated `frontend/lib/schema.generated.ts`, the allowlisted `frontend/app/api/health/[check]/route.ts`, and root loading/error boundaries. The starter page was not replaced. No screenshots were captured.
- Added `backend/tests/test_api.py`, `backend/tests/integration_bff.py`, and `docs/api.md`; updated `docs/architecture.md`.
- Updated `backend/requirements.txt`, `frontend/package.json` and `frontend/package-lock.json`. Installed DRF 3.18.3 and drf-spectacular 0.30.0 (their installed dependency metadata accepted Django 6.1.3), plus frontend `server-only` and development dependency `openapi-typescript` 7.13.0. No existing framework upgrade was made.
- No models or migrations were added or applied. `backend/db.sqlite3` was not opened or modified.

## API and data

- Django GET `/api/v1/health/live`, `/api/v1/health/ready`, and `/api/v1/schema`; `/api/v1/public/` and `/api/v1/admin/` are reserved empty namespaces.
- Next GET `/api/health/live` and `/api/health/ready` are the only allowed proxy operations. No arbitrary upstream URL or request forwarding is accepted.
- Django API error envelopes include code, generic message, generated request ID and UTC timestamp. Readiness returns 503 without database details. Next maps upstream errors to safe generic messages; BFF-generated errors may not have an upstream request ID.
- DRF defaults to authenticated permissions and 20-item page-number pagination; explicit public-read-only and superuser classes are supplied for future endpoints. There are no application write endpoints in this phase.
- Existing environment names used remain `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `DATABASE_URL`, `TEST_DATABASE_NAME`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`, `BACKEND_URL` and `NEXT_PUBLIC_SITE_URL`; no new credential variables or values.

## Verification and evidence

Backend commands from repository root used `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key` and no database URL:

| Command | Result |
| --- | --- |
| `backend/venv/bin/python backend/manage.py check` | Passed. |
| `backend/venv/bin/python backend/manage.py test tests` | Passed, 11 tests. Readiness success and failure use mocked database connections; health, request IDs, schema, 404/405, settings and permission conventions covered. |
| `backend/venv/bin/python backend/manage.py makemigrations --check --dry-run` | Passed, no changes. |
| `backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase02-schema-validated.json` | Passed. |

The first backend test run failed because the generated schema expresses the enum by reference and the database patch interfered with teardown; both tests were corrected and subsequent runs passed.

Frontend commands from `frontend/`: `npm run lint`, `npm run typecheck`, and `npm run build` passed. `npx openapi-typescript /tmp/opencode/phase02-schema.json -o lib/schema.generated.ts` generated the types used by the client. Schema tests check the health fields, enum and formats. `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_bff.py` passed: an isolated local Next server fetched Django liveness through a local test upstream, and exercised dummy-database readiness failure, allowlist rejection, malformed upstream payload and timeout. The test does not access the configured PostgreSQL database. Invalid request-body validation is not applicable to the current GET-only endpoints; unsupported POST is tested as 405.

## Security, warnings and owner actions

- Live database connectivity, successful readiness against PostgreSQL, migration plans and migrations were not run because the configured target is not confirmed development-only. Identify a safe development database and separate disposable test database to complete that verification.
- `sslmode=require` from Phase 01 encrypts traffic without full certificate identity verification; configure `verify-full` and a trusted CA as appropriate.
- Readiness is intentionally public and signals database availability; restrict it at the deployment edge if necessary. Production Django admin is disabled, and future privileged endpoints must enforce superuser permissions on the backend.
- Existing credential exposure remains an owner-managed warning. No secrets were reproduced, rotated or changed.
- Frontend boundaries were built and typechecked, but no browser screenshot or responsive visual testing was performed. No provider integrations or deployment actions occurred.

## Rollback

Revert this phase's listed source, documentation and manifest changes without touching existing `.env`, SQLite, prior reports or unrelated work. Reinstall dependencies from the restored manifests if needed; no database rollback is necessary.
