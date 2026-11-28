# Phase 01 — environment and PostgreSQL

**Status: IMPLEMENTED — VERIFICATION PENDING.** Configuration and isolated tests are implemented. Live PostgreSQL connectivity and migrations have not been verified because the existing target has not been established as an approved development database. Acceptance gate: **pending live verification**, not a pass.

## Completed scope and changes

- `backend/config/settings.py`: boolean/list settings parsing, required secret key, production host/database validation, trusted origins, secure production cookies and HTTPS redirect, PostgreSQL URL parsing, hosted TLS and zero connection lifetime, optional separate test database name, SQL logger restricted to warnings and above. Existing Cloudinary and Resend settings retained without implementing those integrations.
- `backend/requirements.txt`: added `dj-database-url>=3.1,<4` and `psycopg[binary]>=3.3,<4`; installed versions 3.1.2 and 3.3.9 respectively in the existing virtual environment.
- `backend/.env.example`, `frontend/.env.example`, and `frontend/.gitignore`: documented variable names/defaults and preserved private-file ignore rules. Existing `backend/.env` was not modified.
- `frontend/next.config.ts`: validates server-only `BACKEND_URL` and public `NEXT_PUBLIC_SITE_URL` as HTTP(S) URLs without credentials. No provider secret is made public; no BFF or application API was added.
- Added `backend/tests/test_settings.py`, `backend/tests/__init__.py`, and `docs/environment.md`; updated `docs/architecture.md` to reflect the new configuration. No UI changes or screenshots.
- No model or migration files created; no database migration applied. Existing SQLite file was not opened or modified. Routes remain Next `/`, `/_not-found`, and Django `/admin/`.

## Environment names

Backend: `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `DATABASE_URL`, `TEST_DATABASE_NAME`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`. Frontend: `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`. No secret values included.

## Verification

Backend commands from repository root with `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key` and no database URL:

| Command | Result |
| --- | --- |
| `backend/venv/bin/python backend/manage.py check` | Passed, no issues. |
| `backend/venv/bin/python backend/manage.py test tests` | Passed, 5 isolated settings tests; no database created or accessed. Repeated after logger change and passed. |
| `backend/venv/bin/python backend/manage.py makemigrations --check --dry-run` | Passed, no changes detected. |

The tests exercise hosted TLS, pooler connection lifetime, test database naming, invalid PostgreSQL URLs/disabled TLS, invalid boolean/trusted origin, and missing production settings. They use invented local settings in isolated subprocesses, not actual environment credentials.

Frontend commands from `frontend/`: `npm run lint`, `npm run typecheck`, and `npm run build` passed. `BACKEND_URL=not-a-url npm run build` and `NEXT_PUBLIC_SITE_URL=not-a-url npm run build` each failed as expected with a validation error and no values printed. `git check-ignore backend/.env backend/db.sqlite3 frontend/.env.local` confirmed ignored private/local files; both example files are not ignored.

## Outstanding verification and security

- PostgreSQL connection, `migrate --plan`, actual migrations, and database-backed tests were not run: the supplied target has not been confirmed as a development-only database. Test configuration must use a separate disposable database/server; Django creates and destroys its test database.
- The hosted default `sslmode=require` encrypts traffic but does not by itself verify the server certificate; use `verify-full` with an appropriate CA for stronger identity verification.
- The SQL logger restriction prevents routine SQL debug output but is not a universal secret-redaction mechanism. Production needs HTTPS proxy, host, CSRF and deployment configuration review. The frontend URL defaults are for local use and must be set for deployment; public variables are build-time values.
- No Cloudinary/Resend service connection was tested. No superuser was created.

## Owner actions and rollback

Identify a safe development PostgreSQL database and a separate disposable test target, supply settings privately, verify connection and migration plan, then apply migrations only to that development target. Create a superuser only after confirming the database. For rollback, restore the modified source/configuration files and remove the new tests, documentation and frontend example, without touching existing `.env`, SQLite, or unrelated user work. Installed packages can remain or be removed deliberately later.
