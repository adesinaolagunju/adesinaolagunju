# Phase 20H — Newsletter Integration Final Acceptance

**COMPLETED WITH WARNINGS.** Functional end-to-end acceptance for the newsletter is complete. The public subscription → confirmation → admin campaign → mocked delivery → unsubscribe workflow was driven through real Django APIs, a real Next.js/BFF production server and headless Chrome using isolated SQLite data and a fake Resend transport inside the Django process. Backend, PostgreSQL concurrency, lint, typecheck, production build, responsive and accessibility checks pass.

Production activation readiness is deliberately separate and remains **verification pending**: no live Resend account, sending domain, production credentials, production migrations, workers, edge/WAF limits, backup restore or live inbox delivery was exercised or changed. See `docs/newsletter-production-readiness.md`.

## Acceptance matrix

| Area | Status | Evidence |
| --- | --- | --- |
| Public gate, consent form and token pages | Verified | Backend-authoritative `GET /api/v1/public/newsletter/status`; browser run at 1440/768/390px; required email and consent fields; accessible live regions. |
| Subscribe, confirm, welcome and unsubscribe | Verified | Real public BFF calls, mocked outbox processing, confirmed subscriber state, suppression and later campaign exclusion. |
| Duplicate and concurrent subscriptions | Verified | Four rapid browser subscriptions produced one subscriber, one confirmation outbox row and one provider call; disposable PostgreSQL concurrency tests passed. |
| Failed confirmation and resend | Verified | Definitive `400` classified `provider_rejected`; resend rotated the token and confirmation succeeded. |
| Rich-text campaign with link, image and cover | Verified | Browser editor inserted a published article link, registered image and cover; saved/reopened content and rendered desktop/mobile previews verified. |
| Recipient counts and explicit activation | Verified | UI count matched database eligibility; activation dialog showed the real count; exact delivery set queued. |
| Mocked test email and campaign delivery | Verified | Approved test recipient accepted; campaign worker accepted exact recipient count; provider IDs and stable keys recorded. |
| Worker safety and recovery | Verified | Backend tests cover `429` retry, terminal `4xx`, uncertain `409`/`5xx`/network/invalid responses, bounded retries, stale workers, expired leases, interrupted sends and ambiguous outcomes. |
| Duplicate activation, cancellation and suppression | Verified | Second activation returns `409`; cancellation, protected suppressions and admin-only removal covered by backend tests; browser proved unsubscribe exclusion. |
| Unauthorized access and private data | Verified | Unauthenticated admin API blocked; CSV export returned `private, no-store` plus `noindex, nofollow`; settings show status only. |
| Invalid/expired tokens and retention dry run | Verified | Invalid and expired links rejected in Chrome; default retention command reported `dry_run=true` with zero deletions. |
| Responsive and accessibility checks | Verified | No horizontal overflow at 390/768/1440px; single `h1`, labelled controls, aria-live status regions and no browser console exceptions. |
| Automated backend and frontend checks | Verified | Django check, migration consistency, SQLite suite, disposable PostgreSQL suite, lint, typecheck and production build all passed. |
| Live Resend/domain verification and inbox delivery | Not implemented | Intentionally out of scope without owner approval; no live key, live send or domain change was used. |
| Production migration, scheduler and edge/WAF provisioning | Verification pending | Hand-off documented; no production infrastructure was touched. |
| Backup/restore and first approved live campaign | Verification pending | Owner must complete the activation checklist before enabling live delivery. |

## Implemented and corrected in Phase 20H

### Backend

- Added `GET /api/v1/public/newsletter/status`, returning only a privacy-safe availability boolean with `no-store` headers.
- Made newsletter reads and writes database-router aware across subscribe, resend, token verification, unsubscribe, rate limiting and cooldowns, so an explicitly routed newsletter database is used consistently.
- Fixed a real defect where four rapid subscriptions created one subscriber but four confirmation outbox rows. An existing unexpired confirmation token is now treated as already queued.
- Added a duplicate-activation guard: once a campaign has a snapshot or is no longer a draft, activation returns `409` and cannot queue a second delivery set.
- Bounded provider timeouts to 10 seconds and asserted the deterministic HMAC idempotency key in the mocked provider log.
- Added `backend/tests/test_newsletter_acceptance.py` for the status endpoint, rapid duplicates, definitive confirmation rejection, resend/token rotation, bounded timeout, invalid/expired/one-click unsubscribe tokens, pause/resume/archive state guards and duplicate activation.
- Added disposable PostgreSQL concurrency coverage and fixed test teardown to close per-thread connections; the suite now runs cleanly when `NEWSLETTER_TEST_POSTGRES_URL` is supplied.

### Frontend

- `frontend/lib/newsletter.ts` now asks the backend for authoritative availability instead of relying only on local environment flags; no secret or setting value crosses to the browser.
- `frontend/components/public/newsletter-panel.tsx` wraps the async gate in Suspense; `/newsletter`, `/newsletter/confirm` and `/newsletter/unsubscribe` are async server pages.
- `frontend/app/api/studio/newsletter-export/route.ts` now sets `X-Robots-Tag: noindex, nofollow` on both success and error responses, matching the backend export headers.
- Fixed two real responsive defects found by the browser harness: the rich-text toolbar expanded past the viewport, and the expanded preview details/iframe widened the document. `frontend/app/globals.css` now constrains both containers and wraps long plain-text preview content.

### Verification harness

- Added `frontend/scripts/capture-newsletter-integration.mjs`, a self-contained real-stack browser harness. It recreates an isolated SQLite fixture, replaces `urllib.request.urlopen` only inside the disposable Django process with a fake Resend transport, starts Django and `next start` on distinct ports, and drives Chrome through the public, admin and delivery workflows.
- The harness asserts provider call URLs, 10-second timeout, stable unique idempotency keys, outbox/campaign states, real recipient counts, duplicate-worker safety, token failures, privacy headers, status-only settings and retention dry-run safety.

## Verification evidence

The following commands were run from the repository root unless stated otherwise:

```text
DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).
```

```text
DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected
```

```text
DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 157 tests in 13.128s
OK (skipped=2)
Found 157 test(s).
System check identified no issues (0 silenced).
```

The two skips are the PostgreSQL-only concurrency placeholders, which were run separately:

```text
NEWSLETTER_TEST_POSTGRES_URL='<disposable PostgreSQL URL>' DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 158 tests in 10.885s
OK
Found 158 test(s).
System check identified no issues (0 silenced).
```

The PostgreSQL URL pointed only to the disposable database `phase20h_test` on a temporary cluster. The cluster was stopped after verification. `DATABASE_URL`, `backend/db.sqlite3`, live keys and production data were not used.

Frontend checks, run in `frontend/`:

```text
npm run lint
> frontend@0.1.0 lint
> eslint
```

```text
npm run typecheck
> frontend@0.1.0 typecheck
> tsc --noEmit --incremental false
```

```text
CLOUDINARY_CLOUD_NAME=test-cloud npm run build
✓ Compiled successfully in 1630ms
✓ Generating static pages using 3 workers (64/64) in 3.4s
```

There is no npm `test` or e2e script in this repository; automated frontend coverage is lint, TypeScript and production build, supplemented by the real-stack browser harness.

### Browser run output

```text
fixture: fresh SQLite database seeded; Resend transport replaced in-process
backend gate: privacy-safe boolean verified
public: backend-authoritative gate, consent fields, accessibility and responsive layout verified
confirmation: definitive rejection, resend, token rotation and confirm verified
duplicates: four rapid subscriptions produced one subscriber and one provider call
subscription: queued confirmation, mocked processing and confirmed subscriber verified
admin: real sign-in form and newsletter navigation verified
privacy: unauthenticated admin access blocked and CSV export headers private
admin: confirmed subscriber and consent history verified
campaign: rich text, published link, media, cover, save and previews verified
delivery: mocked test email accepted through the admin workflow
delivery: explicit activation, exact recipient counts, worker results and duplicate safety verified
unsubscribe: suppression recorded and later campaign excluded the address
tokens: invalid and expired links rejected through the public BFF
provider log: stable idempotency keys and bounded timeout verified
retention: default dry run only (dry_run=true batch_size=500 max_seconds=30 ...)
Phase 20H end-to-end browser evidence complete: 15 screenshots.
```

Fifteen screenshots are in `report/assets/phase-20h/`:

- `01-public-newsletter-1440.png`, `01-public-newsletter-768.png`, `01-public-newsletter-390.png`
- `02-resend-confirmation-1440.png`
- `03-admin-confirmed-subscriber-1440.png`
- `04-campaign-editor-desktop-1440.png`, `04-campaign-editor-mobile-390.png`
- `05-test-email-confirmation-1440.png`
- `06-activation-confirmation-1440.png`
- `07-campaign-delivery-results-1440.png`
- `08-unsubscribe-1440.png`
- `09-later-exclusion-1440.png`
- `10-invalid-token-1440.png`
- `11-expired-token-1440.png`
- `12-settings-status-only-1440.png`

## Warnings and verification pending

- Live Resend delivery, sending-domain verification and actual inbox arrival were intentionally not exercised. Provider acceptance in the UI means “provider received the message,” never “arrived in the inbox.”
- The browser evidence used fixture data and a fake provider inside the isolated Django process. It verifies integration and UI behaviour, not production deliverability or owner-approved content.
- Production environment values, migration execution, supervised workers, edge/WAF rate limits, forwarded-header handling, backups and a first approved live campaign remain pending; all are documented in `docs/newsletter-production-readiness.md`.
- Retention remains manual opt-in only. `apply_newsletter_retention` defaults to dry run and requires `--apply`; no scheduler or request handler performs cleanup.
- No secrets, credential values or live addresses are included in code, reports or screenshots. Settings UI remains status-only.
- No commits, pushes, deployments, credential changes, production migrations or live emails were performed. All prior phase changes remain uncommitted.

## Owner actions

1. Review `docs/newsletter-production-readiness.md` and supply the required environment values through the deployment secret store.
2. Verify the Resend domain, publish the approved privacy notice and mailing address, and confirm the approved sender identity.
3. After backup confirmation, run the migration preflight and production migrations on the explicitly approved target.
4. Provision the bounded outbox and campaign workers, with overlap control and monitoring.
5. Configure edge/WAF limits and overwrite spoofable forwarded headers; keep the one-click endpoint public.
6. Run one approved test email and verify both provider logs and the real inbox before enabling live flags.
7. Enable `NEWSLETTER_ENABLED`, then `NEWSLETTER_CAMPAIGNS_ENABLED` only when ready for a first real edition with explicit recipient-count confirmation.
8. Keep `apply_newsletter_retention --apply` under explicit operator control and review dry-run counts first.

Functional acceptance is complete. Stop here; no production activation was performed.
