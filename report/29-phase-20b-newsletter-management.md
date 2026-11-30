# Phase 20B — Newsletter and subscriber management

**PARTIALLY IMPLEMENTED — functional completion criteria not met.** Subscription, confirmation, unsubscribe, a limited private subscriber list and plain-text draft editing have been implemented. Campaign delivery and substantial management, privacy and testing requirements remain unimplemented. This is not a complete newsletter system and should not be enabled in production as-is.

## Implemented

- Subscription accepts a validated email and explicit consent, normalizes case, records the consent request time and configured privacy-policy version, and creates a pending subscriber. Case-insensitive database constraints were added for subscribers and suppression addresses.
- Random confirmation and unsubscribe tokens are stored only as SHA-256 hashes with expiry and single-use tracking. Token-bearing links use URL fragments; pages require an explicit POST action, rather than changing state on a link-preview GET. A confirmation transitions to confirmed; unsubscribe sets suppression; resubscription requires a fresh confirmation and does not remove non-unsubscribe suppressions.
- Confirmation and welcome emails use server-side Resend HTTP calls with plain-text and inline-styled HTML, stable request keys and generic public subscription responses. Newsletter sending is disabled by default. No campaign-sending implementation exists.
- A database-backed global hourly request budget is shared between backend processes and does not trust forwarded client headers. It is a global availability safeguard, **not** per-visitor abuse protection; all visitors share it.
- Added `/newsletter`, explicit-action confirmation and unsubscribe pages, same-origin bounded JSON BFF, footer form when an approved privacy URL is configured, and a superuser-protected Studio subscriber list and plain-text draft creation/editing.

## Files and migration

- Backend: `backend/config/settings.py`, `backend/core/models.py`, `backend/core/newsletter_views.py`, `backend/core/urls.py`, `backend/core/migrations/0014_phase20b_subscription.py`, `backend/tests/test_newsletter_subscription.py`.
- Frontend: `frontend/app/api/newsletter/[action]/route.ts`, `frontend/app/(public)/newsletter/page.tsx`, `frontend/app/(public)/newsletter/confirm/page.tsx`, `frontend/app/(public)/newsletter/unsubscribe/page.tsx`, `frontend/components/public/newsletter.tsx`, `frontend/components/public/shell.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/components/admin/studio-shell.tsx`, `frontend/components/admin/newsletter-subscribers.tsx`, `frontend/app/(admin)/admin/(studio)/newsletter/page.tsx`, `frontend/scripts/capture-newsletter.mjs`.
- Evidence: `report/assets/phase-20b/` and this report. No dependency was added.
- Migration `0014_phase20b_subscription` adds policy version, case-insensitive constraints and rate buckets to the existing foundation. Existing case-colliding records would need careful reconciliation before applying the constraint. Migration was applied only in disposable isolated tests; no live database was migrated.

## Routes, templates and configuration

- Public backend: `POST /api/v1/public/newsletter/subscribe`, `/confirm`, `/unsubscribe`. Same-origin BFF: `POST /api/newsletter/[action]`.
- Private backend: `GET /api/v1/admin/newsletter/subscribers`, `GET`/`POST /api/v1/admin/newsletter/campaigns`, `PATCH /api/v1/admin/newsletter/campaigns/<id>`. Studio BFF and `/admin/newsletter` use the existing internal authentication and superuser checks; mutations use existing Origin/CSRF protection.
- The two transactional email templates use a minimal navy, green and soft-white inline HTML layout and plain-text alternative. They do not yet satisfy the requested complete branded template, sender identity, privacy link and mailing-address requirements.
- Environment variable names: `NEWSLETTER_ENABLED`, `NEWSLETTER_SITE_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_PRIVACY_URL`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `NEXT_PUBLIC_SITE_URL`, `BACKEND_URL`, `INTERNAL_AUTH_SECRET`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `CLOUDINARY_CLOUD_NAME`, `NEWSLETTER_SCREENSHOT_DIR`.
- There is no campaign batch execution command. Do not configure a scheduler for one: durable campaign execution has not been implemented.

## Verification

Commands run from `backend/` with isolated in-memory SQLite and synthetic settings:

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations core --name phase20b_subscription` — created migration.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` — no issues.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` — no changes.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests.test_newsletter_subscription --verbosity 2` — initial 3 tests passed. Subsequent tests were added and included in the full run.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` — 90 tests passed. Newsletter tests mock Resend and exercise opt-in, case-normalized resubscription, confirmation reuse, expiry, unsubscribe, suppression, invalid email, missing consent, provider failure, disabled sending, a shared rate budget, unauthorized admin access and draft create/edit.

Commands from `frontend/`:

- `npm run lint`, `npm run typecheck` — passed.
- `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` — passed; 55 static pages generated.
- `NEWSLETTER_SCREENSHOT_DIR=../report/assets/phase-20b node scripts/capture-newsletter.mjs` — passed. This uses a local mock backend, checks newsletter form/required consent markup, a fixture BFF request, and desktop/tablet/mobile screenshots and overflow alongside earlier browser regressions.
- Synthetic screenshots: [desktop](assets/phase-20b/newsletter-desktop.png), [tablet](assets/phase-20b/newsletter-tablet.png), [mobile](assets/phase-20b/newsletter-mobile.png).

No command failure was observed. No standalone frontend test script is defined in `frontend/package.json`. Browser verification did not exercise actual form submission via UI, confirmation/unsubscribe UI, Studio management or campaigns. Real devices and assistive technologies were not tested.

## Security, limitations and unfinished work

- Campaign delivery, bounded worker/management command, per-recipient state transitions, idempotent retries, ambiguous-outcome recovery and sending confirmation are **not implemented**. No test-send or bulk-send endpoint exists. Drafts are plain text; rich-text editing, media insertion, previews, duplication, archiving and deletion are absent.
- Subscriber count/growth statistics, search, filtering, sorting, pagination, detail/history, suppression management, CSV export, deletion/anonymization, retention controls and privacy-aware audit are absent. The private list is capped at the first 100 records.
- The global rate budget is not a substitute for trusted, distributed per-client edge limits; it can be exhausted by one actor and deny service to everyone. Concurrency-specific subscription and delivery tests were not run. Existing records with differing case can prevent the new unique constraint migration.
- Provider failures are swallowed to preserve generic public responses; failed confirmations and welcome emails have no durable retry or status tracking. A welcome-email failure can leave a confirmed subscriber without an unsubscribe link. Unsubscribe tokens expire after one year and there is no replacement flow. These limitations must be resolved before enabling subscriptions.
- The system has no approved privacy policy or mailing address of its own. `NEWSLETTER_PRIVACY_URL` and backend policy-version configuration are independent and must be coordinated. Subscriber email and tokens are not intentionally logged by the new code; deployment logs, monitoring, token retention, database access and backups require review.
- Live provider configuration, verified sender, real delivery, real unsubscribe behavior, safe PostgreSQL migration and legal/privacy review were not verified. No live email was sent. Owner authorization is required before a live test.

## Owner actions and rollback

Keep `NEWSLETTER_ENABLED` disabled until the incomplete workflows and security/privacy limitations are addressed and an approved policy and sender are configured. Approve any future live test and safe target migration explicitly. To roll back, remove only Phase 20B changes listed above; after any future application, reversing the migration can affect stored private data and requires owner approval. Prior uncommitted work and credentials were preserved.
