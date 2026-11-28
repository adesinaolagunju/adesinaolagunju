# Phase 00 — baseline, repository safety and architecture

**Status: COMPLETED WITH WARNINGS.** Baseline and proposed architecture documented; no live database or external service was accessed. Architecture choices are proposed rather than implemented, and Phase 01 remains future work.

## Completed scope and files

- Added `DEVELOPMENT_POLICY.md` and root `AGENTS.md` to preserve and surface the owner's revised policy.
- Added `docs/architecture.md`: current and proposed system, current and planned route inventory, data classification, five ADRs (PostgreSQL, DRF, same-origin BFF, authentication and deployment), commands and implementation sequence.
- Updated root `.gitignore` to ignore backend virtual environment, Python caches and SQLite files, retaining existing environment-file rules. This does not modify or remove existing files.
- Added `npm run typecheck` to `frontend/package.json`; starter UI and functionality remain unchanged.
- No application models, migrations, API endpoints, credentials, environment values, or dependencies changed. No screenshots: no UI changes.

## Inventory and compatibility

- Python 3.14.4; Django 6.1.3; python-dotenv 1.2.4 installed (requirement >=1.0,<2). Node v22.23.2; npm 10.9.8; Next 16.4.6; React 19.3.0; Tailwind 4.3.3. Package managers remain pip and npm.
- Read installed Next.js App Router environment and backend-for-frontend guides: server-only values lack the `NEXT_PUBLIC_` prefix, route handlers are publicly reachable and need authorization. Frontend lint, typecheck and build succeeded with currently installed packages. DRF and PostgreSQL driver compatibility is not yet verified; neither is installed or added.
- Git status before changes showed all project files untracked and no tracked files or commits in the earlier history check. Existing `.env`, virtualenv, generated Next files and dependencies were ignored; `git check-ignore backend/.env backend/db.sqlite3 backend/venv frontend/node_modules` confirmed the new SQLite rule and other ignores.
- Existing route inventory: `/` and framework `/_not-found` in Next; Django `/admin/` plus admin subroutes. No custom APIs. No database schema was inspected.
- Environment names only: `SECRET_KEY`, `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`.

## Verification evidence

Backend commands used `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=baseline-only-not-a-secret`, avoiding the local environment file and using a non-secret placeholder:

| Command after the above environment prefix | Result |
| --- | --- |
| `backend/venv/bin/python backend/manage.py check` | Passed, no issues. |
| `backend/venv/bin/python backend/manage.py test` | Completed, 0 tests discovered; no application tests verified. |
| `backend/venv/bin/python backend/manage.py makemigrations --check --dry-run` | Passed, no changes detected. |
| `backend/venv/bin/python backend/manage.py check --deploy` | Completed with seven warnings: HSTS, HTTPS redirect, placeholder key, secure session cookie, secure CSRF cookie, DEBUG and allowed hosts. The placeholder key warning does not assess the actual key. |

Frontend, from `frontend/`:

| Command | Result |
| --- | --- |
| `npm run lint` | Passed. |
| `npx tsc --noEmit --incremental false` | Passed. |
| `npm run typecheck` | Passed after adding script. |
| `npm run build` | Passed; `/` and `/_not-found` statically generated. |

Isolated dependency installation: `d=$(mktemp -d /tmp/opencode/phase00-npm-XXXXXX)`; `cp frontend/package.json frontend/package-lock.json "$d/"`; `npm ci --ignore-scripts --prefix "$d"` succeeded, installed 367 packages and reported zero audit vulnerabilities. Lifecycle scripts were intentionally disabled; a full `npm ci` in the project was not run because it replaces the existing `node_modules` tree. npm warned the installed ESLint 9 version is no longer supported; no upgrade was made.

Redacted secret scan: a Python wrapper invoked `gitleaks dir --no-banner --redact=100` separately for 16 selected backend/frontend source and configuration files, suppressing scanner output; zero files reported findings and zero scanner errors. A second identical scan covered four new/changed policy, architecture, ignore and manifest files, also zero findings/errors. Environment files, Git history, generated content, binary files and unselected files were excluded; this is not a comprehensive exposure assessment. Earlier source credentials appeared in session output; owner accepted management responsibility under the revised policy. No secrets were reproduced.

## Warnings, owner actions and remaining verification

- The local SQLite file was preserved and not opened. PostgreSQL is not configured; no connection, migration plan or database migration was attempted. Use only a confirmed development database for migrations and separate disposable test data.
- Production hardening is outstanding; `DEBUG` is enabled, allowed hosts are empty, and service integration and authentication decisions are not implemented. Deployment warnings above require environment-specific resolution.
- No CI, application tests, actual deployment architecture or frontend/backend integration exists. DRF, PostgreSQL driver, production settings and service availability remain to be verified in later phases.
- Prior credential exposure remains a security consideration; the owner manages credentials. No rotation or Git configuration changes were made.

## Rollback

To reverse this phase, remove the added guidance and architecture documents, remove the added root ignore patterns, and remove the `typecheck` script, taking care not to disturb unrelated work. Existing data, credentials and migration history were not changed.
