# Phase 6c: database safety guard, backend verification, label fix

Branch: `restructure/phase-6c-db-guard` (from `restructure/phase-6b-studio-editors`). Not pushed, not deployed.

## Where `.env` was being loaded, and why

- `backend/config/settings.py` called `load_dotenv(BASE_DIR / '.env')` unconditionally at import.
- `manage.py` defaulted `DJANGO_SETTINGS_MODULE` to `config.settings`, so `manage.py test` used the normal settings, not the test settings.
- Result: with no `DATABASE_URL` in the shell, the value from `backend/.env` was used. That value points at a remote host (a hosted pooler), not the disposable local PostgreSQL. Earlier runs therefore tried to create `test_postgres` on that host.
- `config/test_settings.py` also imported `config/settings.py`, so it inherited the `.env` load and the same remote `DATABASE_URL`.
- `.github/workflows/ci.yml` set `POSTGRES_TEST_URL` but not `DATABASE_URL`, and `settings.py` required `DATABASE_URL`. The CI test steps would have stopped at settings import. The change below also fixes that path (not verified on GitHub; see Owner checks).

No `.env` file was opened or printed in this phase.

## The guard (fail closed)

| Piece | Location | What it does |
| --- | --- | --- |
| Host check | `backend/config/db_guard.py` (`check_local_database_host`) | Allows `localhost`, `127.0.0.1`, `::1`, plus hosts listed in `ALLOWED_TEST_DB_HOSTS` (comma-separated, for CI service hosts). Raises `ImproperlyConfigured("Refusing to run tests against a non-local database host '<host>'.")`. Only the host is printed, never the URL or password. An empty host is refused. |
| Test context | `db_guard.is_test_invocation`, `settings.TESTING` | True for `manage.py test …` and for the test settings modules. |
| `.env` skipped | `backend/config/settings.py` | `load_dotenv` is skipped when `TESTING` is true or `PYTHON_DOTENV_DISABLED=1`. |
| Test URL first | `settings.py` | In test contexts `POSTGRES_TEST_URL` is used before `DATABASE_URL`. |
| Guard before connection | `settings.py` (after parsing the URL) and `config/test_settings.py` (replaces the old loopback check) | Both run at import, before Django opens or creates any database. |
| Test runner default | `backend/manage.py` | `manage.py test` defaults to `config.test_settings`. Other commands keep `config.settings`. |
| Seed command | `core/management/commands/seed_topics.py` | Calls the guard on the configured host before writing anything. Other management commands are owner operations (imports, cleanup, retention), not development seeds, so they are not guarded. |
| Tests | `backend/tests/test_db_guard.py` (8 tests) | Remote host refused; message names only the host; empty host refused; loopback allowed; CI host allowed when listed and remote still refused; default allowed set; test invocation detection; test run uses test settings without dotenv. None needs a database. |

CI (`.github/workflows/ci.yml`): the service container is reached through `127.0.0.1`, so the loopback allowance covers it. No `ALLOWED_TEST_DB_HOSTS` entry is needed. If the service is later reached by another name, set `ALLOWED_TEST_DB_HOSTS` in the job env.

## Refusal proof

Command (run after the guard was committed, `f9235bb`; `/usr/bin/python3` is the interpreter used in this environment; `SECRET_KEY` is a synthetic placeholder because settings require it before the guard runs):

```
PYTHON_DOTENV_DISABLED=1 SECRET_KEY=refusal-proof-synthetic-key-not-a-secret DATABASE_URL=postgres://user:pass@example.invalid:5432/x /usr/bin/python3 manage.py test tests
```

Output (final lines, exit code 1; the full traceback passes through `config/settings.py` line 70 and `config/db_guard.py`, and no connection is attempted):

```
  File "/home/adesina-olagunju/Documents/adesinaolagunju/backend/config/db_guard.py", line 26, in check_local_database_host
    raise ImproperlyConfigured(f"Refusing to run tests against a non-local database host '{host or ''}'.")
django.core.exceptions.ImproperlyConfigured: Refusing to run tests against a non-local database host 'example.invalid'.
Exit code: 1
```

The password (`pass`) and the full URL are not printed.

## Disposable database used for verification

- PostgreSQL 18.6 started from a fresh `initdb` in the session scratch directory, listening on `127.0.0.1:55432` with TCP only (Unix sockets disabled because the socket path was too long). Trust auth, loopback only, disposable.
- Docker was not running, so it was not used. The system PostgreSQL on `127.0.0.1:5432` was not used because its data directory belongs to a system service.
- Environment for backend commands: `PYTHON_DOTENV_DISABLED=1`, a synthetic `SECRET_KEY`, `DATABASE_URL=postgresql://dbtest@127.0.0.1:55432/phase6c_migrate`, `POSTGRES_TEST_URL` for the same server, `TEST_DATABASE_NAME=test_phase6c`.

## Backend verification results

| Check | Result |
| --- | --- |
| `manage.py check` | no issues |
| `manage.py makemigrations --check --dry-run` | no changes detected |
| `manage.py test tests.test_db_guard` | 8 tests OK (no database) |
| `manage.py test tests` (full suite) | **218 tests OK** (210 from before plus 8 guard tests) |
| Migrations on `phase6c_migrate` | `migrate` to latest; `migrate core 0036`; `migrate core 0037`; `migrate core 0036`; `migrate core 0037`. All succeeded; 0037 unapplied and reapplied cleanly. |
| `npm run gen:api:check` (backend environment) | `lib/schema.generated.ts is up to date` |

Nothing in the backend code needed fixing beyond the guard.

## Frontend verification

| Check | Result |
| --- | --- |
| `npx eslint .` | 0 warnings, 0 errors |
| `tsc --noEmit` | clean |
| Unit (vitest) | 97 tests pass (19 files) |
| Build with the fixture up | passes |
| Playwright, fresh fixture | see "E2E result" below |

## Label fix (Step 3)

`EditorShell` now shows, for a published or scheduled item, **Update** and **Unpublish** (no Save draft; Update saves and keeps the status). A draft shows **Save draft** and **Publish**. Unit tests cover the three states (`editor-shell.test.tsx`). The e2e specs that saved a live item now click Update (services, initiatives, experience).

## E2E result

Full run on a fresh fixture after a production build: 90 passed, 1 failed. The failure was the Experience spec, which expected "Saved." after Update on a live credential (Update now reports "Published."). The spec was corrected and re-run: 1 passed. Total: 91 of 91 passing.

## Test counts

| Suite | Before Phase 6c | After Phase 6c |
| --- | --- | --- |
| Backend | 210 OK (last full run in 6b; not re-run in that session) | 218 OK |
| Unit | 94 pass | 97 pass |
| E2E | 91 pass | 91 pass |

## Commits

- `f9235bb` Phase 6c guard (settings, test settings, manage.py, seed command, `db_guard.py`, guard tests)
- `d5e90f3` Phase 6c label fix (EditorShell, unit tests, e2e clicks)
- `d5e90f3`-series follow-up: Experience e2e expectation after Update (see E2E result)
- Report commit (this file)

## Owner checks (remote database)

These are for you to check on the remote database. Nothing in this phase connected to it for changes.

1. A `test_postgres` database already existed on the remote host when the earlier `manage.py test` ran. It was not created or dropped by that run. Check whether it is a leftover from an earlier test run and remove it if you no longer need it.
2. No restructure migrations were applied to the remote database by this phase. Check its migration history yourself and confirm it matches what you expect. All migration verification in this phase ran only against `127.0.0.1:55432`.
3. Rotate or review the credentials in the local `backend/.env`, since they were present in a file the test runs read. Consider whether that file should exist on this machine at all.
4. Check that the GitHub Actions backend job passes on the next push (the CI path changed; it was not run on GitHub in this session).
