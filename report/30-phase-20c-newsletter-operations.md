# Phase 20C — Newsletter operations

**PARTIALLY IMPLEMENTED.** This phase adds working subscriber administration and a conservative campaign queue, but does not meet the requested completion criteria. Keep newsletter and campaign delivery disabled in production until the unresolved limitations and verification below are addressed. Live provider verification is an owner-controlled deployment step, not the reason implementation remains incomplete.

## Implemented

- Subscriber API: database pagination, email search, status/date filters, ordering, aggregate status/suppression counts, monthly creation counts and detail views. New consent events record subsequent requests, confirmations, unsubscriptions and administrative suppression. Historical events from before this migration cannot be reconstructed.
- Private Studio: subscriber summary, filters, paging, detail/history, suppression actions, deletion/anonymization and CSV download. Deletion retains a privacy suppression; subscribers referenced by delivery records are anonymized instead of removed. Export prefixes formula-like cells and uses private no-store headers. Admin audit records action and actor without recipient data.
- Campaign drafts now accept title and preview text. The existing plain-text editor supports duplication, draft archiving, preview and explicit queueing. Desktop/mobile previews use the same escaped-plain-text HTML rendering function as delivery; previews run in sandboxed iframes. Campaign status/counts and pause/cancel actions are exposed.
- Activation requires an explicit confirmed recipient count, enabled/configured sender, eligible confirmed recipients, an immutable subject/body snapshot and a unique delivery row per recipient. Suppression is checked during snapshot and immediately before the provider call.
- `process_newsletter_campaigns` has bounded batches, optional campaign selection, dry run and configuration gating. Database claims have leases and stable campaign/subscriber idempotency keys. Accepted, skipped, failed and ambiguous attempts are distinguished; expired claims become uncertain and are not automatically resent. An accepted provider response does not prove inbox delivery.
- Superuser-only test-send accepts only configured recipients and requires explicit confirmation. It records a keyed recipient digest and provider outcome. Real sending is disabled by default.
- Unsubscribe replacement requests return generic results and send a new expiring link to a confirmed subscriber. Added hashed database-backed proxy-address and address budgets alongside the existing global budget; behind the Next.js proxy, the backend address bucket is shared, **not** a verified visitor IP.

## Files and data

- Backend: `backend/config/settings.py`, `backend/core/models.py`, `backend/core/newsletter_views.py`, `backend/core/newsletter_campaigns.py` (new), `backend/core/urls.py`, `backend/core/management/commands/process_newsletter_campaigns.py` (new), `backend/tests/test_newsletter_operations.py` (new).
- Migrations: `0015_phase20c_newsletter_operations`, `0016_phase20c_test_delivery`, `0017_phase20c_indexes`. These add campaign snapshot/claim fields, consent/admin/test-delivery records and indexes. Applied only to disposable SQLite test databases. Prior migration `0014` still requires a careful case-collision assessment before application to an existing database; no records were merged or deleted.
- Frontend: `frontend/components/admin/newsletter-subscribers.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`, `frontend/app/api/studio/newsletter-export/route.ts`, `frontend/app/api/newsletter/[action]/route.ts`, `frontend/components/public/newsletter.tsx`, `frontend/app/(public)/newsletter/unsubscribe/page.tsx`.
- No dependency added. Evidence under `report/assets/phase-20c/`.

## Interfaces, configuration and processing

- Protected subscriber list and detail: `/api/v1/admin/newsletter/subscribers` and `/api/v1/admin/newsletter/subscribers/<id>`; CSV: `/api/v1/admin/newsletter/subscribers/export`. Mutations are available only through existing internal superuser authorization and Studio CSRF/origin checks.
- Protected campaign action/preview: `/api/v1/admin/newsletter/campaigns/<id>/action`; existing draft APIs and Studio BFF are extended. Public replacement-link endpoint: `POST /api/v1/public/newsletter/replacement`, proxied through `POST /api/newsletter/replacement`.
- Public routes remain `/newsletter`, `/newsletter/confirm`, `/newsletter/unsubscribe`; Studio remains `/admin/newsletter`.
- New setting names: `NEWSLETTER_CAMPAIGNS_ENABLED`, `NEWSLETTER_TEST_SEND_ENABLED`, `NEWSLETTER_TEST_RECIPIENTS`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `NEWSLETTER_PRIVACY_URL`. Existing names include `NEWSLETTER_ENABLED`, `NEWSLETTER_SITE_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `NEXT_PUBLIC_SITE_URL`, `BACKEND_URL`, `INTERNAL_AUTH_SECRET`.
- After explicit owner approval and full operational review, the bounded command interface is `python manage.py process_newsletter_campaigns --batch-size 25 --max-batches 4`; optional `--campaign-id` narrows the run, and `--dry-run` counts pending rows without sending. No scheduler was configured or activated. **Do not enable or run live delivery based solely on this report.**
- Campaign template uses escaped plain text in inline-styled navy/green/gold/soft-white HTML and plain text, configured sender/address/privacy values and an unsubscribe link. Transactional templates remain the previous minimal implementation.

## Verification

From `backend/`, using `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key`:

- `venv/bin/python manage.py makemigrations core --name phase20c_newsletter_operations`, `--name phase20c_test_delivery`, and `--name phase20c_indexes` — generated migrations 0015–0017.
- `venv/bin/python manage.py check` — no issues.
- `venv/bin/python manage.py makemigrations --check --dry-run` — no changes detected.
- `venv/bin/python manage.py test tests.test_newsletter_operations tests.test_newsletter_subscription --verbosity 1` — initial run failed because a test incorrectly checked plain-text content for HTML markup; corrected to inspect HTML. Final targeted run passed 10 tests before two further tests were added.
- `venv/bin/python manage.py test tests --verbosity 1` — final run passed 96 tests. Mocked provider tests cover recipient snapshot, suppression after snapshot, deterministic idempotency key, duplicate activation, ambiguous outcomes, expired lease, disabled activation, dry run, test-recipient allowlist, explicit confirmation, cancellation, replacement request and subscriber pagination/export/deletion.

From `frontend/`:

- `npm run lint` — initial failure due to a download link violating the Next.js link rule; corrected and final run passed.
- `npm run typecheck` — passed.
- `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` — passed; 56 static pages generated.
- `NEWSLETTER_SCREENSHOT_DIR=../report/assets/phase-20c node scripts/capture-newsletter.mjs` — passed with a local mock backend. [Desktop](assets/phase-20c/newsletter-desktop.png), [tablet](assets/phase-20c/newsletter-tablet.png), [mobile](assets/phase-20c/newsletter-mobile.png) show the public page. The fixture checks markup, overflow and a BFF fetch, not a user-driven full workflow. No requested Studio/preview screenshots were captured.
- `git diff --check` from repository root — passed for tracked changes.
- `command -v postgres` — exit 1; no local PostgreSQL executable found. No disposable PostgreSQL instance was provided or contacted. SQLite results do not establish PostgreSQL concurrency correctness.

No live email, deployment, scheduler activation, production migration or credential changes occurred.

## Remaining limitations and security

- Rich-text editor, Cloudinary image insertion, published-content linking, autosave, eligible draft deletion, full delivery history and interactive charts are absent. Current campaign body is plain text. Preview text is displayed in Studio but is not rendered as an email preheader. Actual campaign sender/privacy/address configuration is read at processing time rather than frozen in the snapshot.
- Transactional confirmation/welcome/replacement email still has no durable outbox or safe recovery; failures are swallowed. Replacement links help with expired unsubscribe links but delivery can fail silently. There is no one-click/List-Unsubscribe endpoint. Existing links expire after one year.
- No configurable retention maintenance command, detailed suppression management, full subscriber export filtering, or separate settings workspace exists. Subscriber growth is a monthly text list, not an interactive chart; dialogs use browser confirmation. Public forms may still appear when backend delivery is disabled.
- The worker does not implement automatic failed retries or retry scheduling. It conservatively leaves ambiguous results uncertain and requires manual investigation; it does not claim provider idempotency lasts indefinitely. Expired lease recovery alone does not recalculate campaign completion. The implementation holds database locks across provider I/O, and crash/concurrency behavior needs PostgreSQL testing and operational review. Only HTTP rejections classified as failed and network/invalid responses classified as uncertain are currently recorded.
- Test sends and campaign sends require configuration but domain verification is not checked against Resend. Test deliveries stuck in processing after interruption have no recovery. No real sender address, domain or legal mailing address was verified.
- Per-client buckets use the immediate backend `REMOTE_ADDR`, which is normally the BFF; all visitors may share a bucket. Trusted edge rate limiting and proxy identity configuration are still needed. There is no per-address cooldown beyond hourly counts.
- Subscriber administrative history predating the new consent-event model is incomplete. Audit retention, suppression retention and anonymization policy require owner review. CSV output is built in memory, which is unsuitable for very large datasets.
- Browser interaction tests for confirmation, unsubscribe, subscriber management, editor, preview and campaign delivery were not run; requested responsive Studio/preview evidence and real-device/assistive-technology review remain outstanding. Concurrency-specific tests, safe retry tests, retention tests and real provider tests were not run.

## Activation and rollback

Keep both newsletter delivery flags disabled until the unfinished functionality, legal/privacy controls, trusted edge limits, concurrency validation and recovery design are completed. The owner must supply and approve sender, policy and mailing address; explicitly approve any live email test and safe target migration. To roll back, remove only Phase 20C changes above while preserving earlier work. Reversing applied migrations could lose operational records and requires explicit owner approval.
