# Phase 20 — Newsletter and subscriber privacy

**Gate: BLOCKED — incomplete implementation.** Only a private data-model foundation was added. There is no usable newsletter subscription or campaign feature, and no newsletter email can be sent by this work. Passing regression checks do not constitute acceptance of Phase 20.

## Scope and changes

- `backend/core/models.py`: added subscriber, token, suppression, campaign and per-recipient delivery models. Subscribers default to pending, campaigns to draft, and a database constraint prevents duplicate delivery rows for a campaign/subscriber pair.
- `backend/core/migrations/0013_phase20_newsletter_foundation.py`: creates the five tables.
- `backend/tests/test_newsletter_foundation.py`: checks default states and delivery-row uniqueness.
- No frontend, API, provider integration, dependencies or dependency-manager changes were introduced by this phase.

The token model has a hash field, purpose and expiry, but **no token generation, hashing, validation or consumption logic exists**. The suppression table is not enforced. Model choices and uniqueness alone do not implement consent, authorization, idempotent sending or privacy guarantees. Email normalization and case-insensitive duplicate handling remain to be designed.

## Migration, routes and configuration

The migration was generated and applied only in Django's disposable test database. It was not applied to `backend/db.sqlite3`, PostgreSQL or any production database. No newsletter endpoints, pages, environment variables or external integrations were added. Existing configuration names used for isolated checks: `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `CLOUDINARY_CLOUD_NAME`.

## Verification

Commands from `backend/`, with synthetic isolated settings:

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations core --name phase20_newsletter_foundation` — generated migration.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` — no issues.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` — no changes detected.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` — 84 tests passed, including the foundation test, using a disposable test database.

Commands from `frontend/`:

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` — passed; synthetic cloud name, 51 static pages generated.

No command failure was observed in these checks. No screenshots were captured because no Phase 20 UI was implemented. Double opt-in, token expiration, unsubscribe, duplicate provider sends, suppression, provider failure, authorization, rate limiting, accessibility and live delivery were not tested because the corresponding workflows do not exist. No live email was sent.

## Security, limitations and owner actions

No public subscriber list or sending route was added. The new tables contain private data if populated; access control, encryption, backups, retention and deletion policies must be addressed before use. Do not populate or deploy this foundation as a working newsletter.

Remaining work includes explicit opt-in and consent capture; secure expiring single-use confirmation and unsubscribe tokens; suppression enforcement; abuse controls suitable for the trusted proxy and a shared deployment; private admin subscriber and campaign management; preview, test-send and explicit campaign confirmation; verified sender configuration with disabled-by-default sending; safe batches, provider idempotency and per-recipient delivery handling; and all requested mocked-provider and UI tests. The existing contact throttle is process-local and sees the proxy address; it must not be treated as a sufficient newsletter production limit.

The owner must approve sender and recipient configuration, privacy and retention policies, any safe deployment database migration, and any live test email before such operations. No live provider, deployment, credentials or production data were changed.

## Rollback

Remove only this phase's model additions, migration and test if the foundation is no longer wanted, preserving prior uncommitted work. If the migration is applied in the future, reversing it would delete newsletter data and requires explicit owner approval.
