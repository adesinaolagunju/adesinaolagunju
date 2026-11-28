# Phase 03 — superuser authentication and session security

**Status: IMPLEMENTED — VERIFICATION PENDING.** Authentication and isolated tests are implemented; production-grade distributed throttling, deployment hardening and verification against a confirmed PostgreSQL development database remain outstanding. Acceptance gate: **not fully passed**.

## Completed scope and files

- Added `backend/core/models.py`, `authentication.py`, `auth_views.py`, and migration `core/migrations/0001_initial.py` with `__init__.py`; updated `core/urls.py`, `core/permissions.py`, `config/settings.py`, `backend/requirements.txt` and `backend/.env.example`.
- Django auth verifies credentials; active superuser status is rechecked on each protected request. PyJWT signs five-minute access tokens and seven-day rotating refresh tokens using an independent key. Server-side session records support logout, revoke-all and replay-triggered revocation. Authentication endpoints require an internal server-only shared secret. Generic failures, login throttling and credential-free audit events are included.
- Added `frontend/lib/admin-auth.ts`, `frontend/app/api/admin/[action]/route.ts`, `frontend/app/admin/page.tsx`, `frontend/app/admin/dashboard/page.tsx`; updated `frontend/.env.example`. Same-origin mutations require an exact Origin and CSRF token. Tokens are host-only HttpOnly, SameSite=Lax cookies, Secure in production; no localStorage. Dashboard displays only a verification shell until backend verification, with no cached private data. Logout can refresh once if access expired.
- Added `backend/config/test_settings.py`, `backend/tests/test_auth.py`, `backend/tests/integration_auth.py`; updated `backend/tests/test_api.py`, `docs/api.md`, and added `docs/admin-auth.md`. No screenshots or interactive responsive visual testing were performed.
- Installed `PyJWT` 2.15.1 and added `PyJWT>=2.10,<3` to requirements. Existing dependency managers retained.

## Routes and migrations

- Django internal `/api/v1/admin/auth/login`, `refresh`, `logout`, `me`, and `revoke-all`; only `me` uses GET, the others use POST. Private routes are excluded from public OpenAPI. Existing public routes remain.
- Next `/admin`, `/admin/dashboard`, and allowlisted `/api/admin/{csrf,login,refresh,logout,me,revoke-all}`. No public signup or password reset added.
- Migration `core.0001_initial` creates the session table. Applied only to disposable SQLite test databases, including a temporary test database under `/tmp/opencode`. No PostgreSQL migration, live user creation, or database connection was attempted; the existing `backend/db.sqlite3` was not opened or modified.

## Environment names

New backend names: `JWT_SIGNING_KEY` and `INTERNAL_AUTH_SECRET`; the frontend also requires the same server-only `INTERNAL_AUTH_SECRET`. Existing `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `DATABASE_URL`, `TEST_DATABASE_NAME`, `BACKEND_URL`, and `NEXT_PUBLIC_SITE_URL` are relevant. No secret values included or existing credential files changed.

## Test evidence

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **17 passed**, using Django's disposable in-memory SQLite test database. Covers invalid and expired tokens, disabled/non-superuser accounts, logout, revoke-all, refresh rotation/replay, direct backend bypass without the internal header, throttling, health and schema. No actual credentials used.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed, no changes.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase03-schema.json`: passed.
- From `frontend/`, `npm run lint`, `npm run typecheck`, and `npm run build`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py`: passed using disposable test users and SQLite; tested Origin and CSRF rejection, login, production Secure/HttpOnly/SameSite cookies, two-user uncached session isolation, and logout after access-cookie expiry. Its initial run failed due to a test assertion treating cookie deletion as cookie creation; the test was corrected and rerun successfully.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_bff.py`: passed prior health regression smoke test with isolated local services.

## Security, limitations and owner actions

- The default in-memory login throttle is per process and backend-IP based. It is not adequate as a distributed production brute-force defense, and all BFF requests may share an IP. Add a shared cache and trusted edge rate limiting before deployment.
- Concurrent refreshes across tabs can cause replay detection to revoke the session. Cross-tab refresh coordination is not implemented. Network/TLS protection for the internal BFF-to-Django connection, audit log retention, production proxy settings and deployment security remain to be configured.
- Set `JWT_SIGNING_KEY` and `INTERNAL_AUTH_SECRET` privately as documented, including the same internal secret on the Next server. Confirm a safe development PostgreSQL target before applying migrations, and use a separate disposable test database. The owner should create a superuser manually only after confirming the database. No live email, deploy, Git configuration or credential rotation occurred.
- The API health and session tests do not verify PostgreSQL locking semantics, distributed cache behavior, production cookie transport, or browser visual accessibility; these remain pending.

## Rollback

Revert the listed source, documentation, example and dependency changes without touching actual credentials, the existing SQLite file, earlier reports or unrelated work. If the migration has subsequently been applied to a database, reversing it destroys session records and requires explicit database-owner approval; no database rollback is required for this phase as executed.
