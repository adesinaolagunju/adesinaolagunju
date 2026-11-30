# Phase 19 — Contact and Resend integration

**Status: IMPLEMENTED — VERIFICATION PENDING.** A private contact inbox, same-origin form proxy and mocked Resend notification flow are implemented. Isolated tests and browser fixtures pass. Distributed abuse protection, verified sender configuration, a live email test and production/privacy review remain pending.

**Gate: PASS for isolated implementation checks; BLOCKED for production acceptance.** The current rate limiter is process-local and sees the BFF proxy address, not individual visitors. A trusted distributed edge limit, owner-approved sender/recipient configuration and owner approval for any live test are required before launch.

## Scope

- Added private `ContactMessage` storage with UUID submission key, name, email, subject, message, consent, inbox status, timestamps and notification state. No contact message content is exposed through a public GET endpoint.
- Added validation for email, message length, consent, honeypot and control characters in email-header fields. The public BFF checks exact Origin, JSON content type and an 8 KiB request limit. The backend applies a `5/hour` throttle by `REMOTE_ADDR`.
- Added server-side Resend HTTP integration with configured sender/recipient, visitor reply-to, plain-text body and a stable provider idempotency key. The message is committed before notification, so a provider outage leaves a failed message in the private inbox. Retry uses the same idempotency key.
- Added `/contact` with labelled fields, consent, success/error states, optional owner-supplied public email/WhatsApp and approved social links; added `/admin/inbox` with read, archive, explicitly confirmed delete and notification retry.
- No live email was sent and no production data, credentials or Git configuration were changed.

## Files changed

- Backend: `backend/core/models.py`, `backend/core/contact_views.py` (new), `backend/core/urls.py`, `backend/core/content_views.py`, `backend/core/migrations/0012_phase19_contact.py` (new), `backend/tests/test_contact.py` (new), `backend/tests/test_content.py` (navigation expectation).
- Frontend: `frontend/app/(public)/contact/page.tsx`, `frontend/app/api/contact/route.ts`, `frontend/app/(admin)/admin/(studio)/inbox/page.tsx`, `frontend/components/public/contact-form.tsx`, `frontend/components/admin/contact-inbox.tsx`, `frontend/components/admin/studio-shell.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/lib/studio-proxy.ts`, `frontend/app/globals.css`, `frontend/lib/schema.generated.ts`, `frontend/scripts/capture-contact.mjs`.
- Documentation/evidence: `docs/contact.md`, `docs/api.md`, this report and `report/assets/phase-19/`.

## Migration, dependencies, API and routes

- Migration `core.0012_phase19_contact` creates the private message table. It was generated using isolated settings and applied only to disposable Django SQLite test databases; no migration was applied to `backend/db.sqlite3` or live PostgreSQL.
- No dependency was added. Resend is called server-side using Python's standard-library HTTP client.
- Public: `POST /api/v1/public/contact` through same-origin `POST /api/contact`; public page `/contact`.
- Protected: `GET /api/v1/admin/contact/messages`, `PATCH`/`DELETE /api/v1/admin/contact/messages/<id>`, `POST /api/v1/admin/contact/messages/<id>/retry`, with allowlisted `/api/studio/contact-messages` routes; Studio page `/admin/inbox`.
- Environment variable names only: `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `DATABASE_URL`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `INTERNAL_AUTH_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_WHATSAPP_NUMBER`, `CLOUDINARY_CLOUD_NAME`, `CONTACT_SCREENSHOT_DIR`.

## Security and privacy

- Public submission validates email, consent, a 10–5,000-character message, bounded name/subject and control-free header fields. Honeypot submissions receive generic acceptance without persistence or notification. UUID idempotency prevents duplicate rows for repeated submissions using the same key.
- Inbox APIs require existing internal authentication and active superuser permissions; BFF mutations require exact Origin and CSRF. Message contents are displayed as text, not HTML. Provider errors and message data are not explicitly logged by the new code; deployment access logs and observability configuration still require owner review.
- Resend notification uses a configured sender address and visitor reply-to. Sender-domain verification is an owner/provider configuration task, not verified by this code. `sent` indicates provider acceptance, not final delivery.
- The provider retry uses the same idempotency key and stops automatic retries after 23 hours from the first attempt. This bounds duplicate risk across the provider's retention window but requires manual handling of older failures. There is no background worker; retry is initiated from the inbox.
- **Rate-limit limitation:** Django's default local-memory cache is per process and the backend sees the BFF proxy IP. The limit is not a reliable distributed per-visitor production control and can cause legitimate visitors to share a bucket. Configure atomic trusted-edge/shared-store abuse controls before production. Do not trust arbitrary client forwarding headers.
- Database encryption, retention, backups, operator access and legal privacy notices are deployment/owner responsibilities; no encryption-at-rest or retention policy was introduced here.

## Verification evidence

All Django commands ran from `backend/` with isolated settings and disposable SQLite. The shown test key and email data are synthetic; no configured PostgreSQL database or real Resend service was contacted.

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations core --name phase19_contact` → generated `core.0012_phase19_contact`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py makemigrations --check --dry-run` → `No changes detected`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests.test_contact --verbosity 2` → `Ran 4 tests in 0.111s` / `OK`. Tests mock Resend and cover duplicate submission, reply-to/idempotency header, outage persistence, retry, invalid email, control-character header injection, consent, honeypot, rate limiting, unauthorized inbox and confirmed deletion.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1` → `Ran 83 tests in 18.627s` / `OK`.
- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py spectacular --validate --file /tmp/opencode/phase19-schema.json` → completed with no output or warnings.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/phase19-schema.json -o lib/schema.generated.ts` → regenerated successfully using `openapi-typescript 7.13.0`.
- From `frontend/`: `npm run lint`, `npm run typecheck`, `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` → passed; production build generated 51 routes. The cloud name is a synthetic fixture for earlier browser regression checks.
- From `frontend/`: `CONTACT_SCREENSHOT_DIR=../report/assets/phase-19 node scripts/capture-contact.mjs` → `Contact form responsive screenshots, labelled email and BFF fixture submission verified; prior browser regressions passed.` The browser fixture posts only to a local mock backend and checks 1440px/390px overflow and form markup; it does not test real Resend.
- From root: `git diff --check` → passed for tracked changes.

## Failures and checks not run

- The initial contact test used literal backslash characters instead of a CR/LF payload and incorrectly expected rejection; the fixture was corrected to send actual CR/LF. A subsequent test encountered the expected throttle on a GET assertion; the isolated cache is now cleared before that assertion.
- The first full suite failed because an existing navigation test did not expect the new Contact link; expected navigation was updated and the final suite passed.
- An initial browser capture hit a cancelled Chrome interception and left its own local processes running. Those fixture processes were stopped, cancellation handling was added, and the final capture passed.
- No owner-approved live test email, verified sender/domain check, real provider delivery/webhook, production database migration, distributed rate-limit test, load test, end-to-end Studio inbox browser test, screen-reader audit or real-device review was run. No email was sent to a real recipient.
- The form's idempotency key is retained for retries in the current page only; reloading the page generates a new key. Synchronous provider attempts may take up to the configured HTTP timeout.

## UX evidence

Synthetic fixtures only: [contact desktop](assets/phase-19/contact-desktop.png) and [contact mobile](assets/phase-19/contact-mobile.png). No visitor or owner PII was used. No admin inbox screenshot was captured.

## Owner actions and rollback

- Implement and verify a trusted atomic distributed rate limit at the deployment edge; determine retention, encryption, access and privacy-notice policy. Configure and verify the sender domain and receiver, and explicitly approve any live test email before it is sent.
- Supply only approved public email/WhatsApp/social details, confirm a safe development PostgreSQL target before applying the migration, and complete real-device and assistive-technology review.
- Revert only Phase 19 files and changes listed above, preserving unrelated work and credentials. The migration was never applied to a live database; reversing it after future deployment would delete private messages and requires explicit owner approval.
- No commits, pushes, deployments, credential changes, live email or production-data modifications were made.
