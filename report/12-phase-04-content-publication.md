# Phase 04 — content domain and publication lifecycle

**Status: IMPLEMENTED — VERIFICATION PENDING.** The domain, filtered public API, protected profile preview and isolated tests are implemented. Verification on PostgreSQL and browser visual review remain pending; the acceptance gate is not fully passed.

## Completed scope and files

- `backend/core/models.py`: reusable timestamp, slug and publication abstractions; `SiteProfile`, `SiteSettings`, `SocialLink`, profile slug reservations and metadata-only audit records. Content records have owners, revisions, approval, status and publication time. Public managers filter approved, published, due records, including parent/settings visibility for related content.
- `backend/core/content_services.py`: active-superuser checks, validated atomic creates and updates, row locking, expected-revision conflict detection, profile slug reservation/history and audit events. Previously public profile slugs redirect only to a currently public target; draft-only slugs do not redirect.
- `backend/core/content_views.py`, `serializers.py`, and `urls.py`: explicit public profile serializers and list/search/detail endpoints, filtered nested settings/social links, plus protected profile preview/update. Public data omits ownership, approval, revision and audit metadata.
- Added `frontend/lib/content.ts`, reusable `frontend/components/admin/` status chip, validation message and confirmation dialog, and session-verified `frontend/app/admin/preview/[id]/page.tsx`. Regenerated `frontend/lib/schema.generated.ts`. Preview uses a request-time session and uncached backend fetch. No public starter UI was replaced.
- Added `backend/tests/test_content.py`; extended `backend/tests/integration_auth.py` to check draft preview visibility with and without an authenticated session. Added `docs/content-domain.md` and updated `docs/api.md`.
- No dependencies or environment names changed. No screenshots or interactive responsive visual testing were performed.

## Migrations and routes

- New `core.0002_siteprofile_profileslug_contentaudit_sitesettings_and_more` creates domain tables; `core.0003_alter_sitesettings_managers_and_more` records manager state. Applied only to disposable isolated SQLite test databases. No production or development PostgreSQL migration or connection occurred; `backend/db.sqlite3` was not opened or altered.
- Public `GET /api/v1/public/profiles`, including `?search=`, and `GET /api/v1/public/profiles/<slug>`; private internal `GET/PATCH /api/v1/admin/profiles/<id>`; Next.js `/admin/preview/<id>`. Existing health and auth routes remain.

## Verification

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **27 passed** using an isolated SQLite test database. Coverage includes future dates, drafts, archives, unapproved content, list/detail/search and related-manager filtering, owner metadata omission, slug collision and redirects, stale revisions, two competing writes, rollback, audit events, service permissions and protected preview/update.
- The competing-write test uses two threads and accepts either a stale-revision rejection or SQLite lock conflict for the losing write. It does not verify PostgreSQL row-locking behavior.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed after generating `core.0003`. An earlier run identified missing manager-state migration; it was generated and the check rerun.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase04-schema-final.json`: passed. `npx openapi-typescript /tmp/opencode/phase04-schema.json -o lib/schema.generated.ts` regenerated frontend types from the validated schema.
- From `frontend/`, `npm run lint`, `npm run typecheck` and `npm run build` passed. Build reports the preview as a partial prerender with request-time server content.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py`: passed using local Next/Django servers and disposable test data. The extended script verifies draft preview content is absent without a session and visible with a valid session, alongside the existing CSRF/session checks.

## Limitations, security and owner actions

- PostgreSQL connectivity, migrations, row locking and concurrent writes were not verified against a live or disposable PostgreSQL target. Confirm a development database and separate disposable test database before applying migrations or verifying PostgreSQL-specific behavior.
- The public starter page does not yet render profile/settings/social modules; the API returns `settings: null` and an empty social-link list when they are unpublished. No frontend content editor or content-creation UI is included.
- Mutation and audit guarantees depend on using the provided services; direct ORM/database writes bypass those guarantees. Profile slugs have redirect history; social-link slugs are unique but have no detail routes or redirect history. Preview requires a valid access cookie and does not automatically refresh it.
- Existing Phase 03 warnings on distributed rate limiting, session refresh coordination and deployment security remain. No production content was created.

## Rollback

Revert the files listed above without disturbing earlier changes or actual credentials. No live database rollback is needed for this phase as executed. If migrations are later applied to a real database, reversing them deletes content and audit tables and requires explicit database-owner approval.
