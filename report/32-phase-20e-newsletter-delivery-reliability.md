# Phase 20E — Newsletter delivery reliability and recovery

**COMPLETED WITH WARNINGS.** Campaign delivery, transactional email delivery and test sends now use committed unique claims, lease-checked finalization, conservative retries and durable outbox state. All available mocked tests pass. PostgreSQL concurrency execution and live Resend verification remain pending because no disposable PostgreSQL target or live provider approval was supplied.

## Implemented

- `backend/core/newsletter_provider.py`: shared Resend transport and outcome classifier. `429` is retryable with `Retry-After` support; other `4xx` responses except `409` are terminal failures; `409`, `5xx`, network failures and invalid responses are uncertain. Retries reuse stable idempotency keys and are never scheduled past Resend's documented 24-hour retention; ambiguous outcomes are terminal.
- `backend/core/models.py` and `backend/core/migrations/0019_phase20e_delivery_recovery.py`: delivery retry/lease fields, `retry_scheduled` state, `NewsletterDeliveryAttempt`, outbox message/attempt models, test-send recovery fields and privacy-safe snapshot storage.
- `backend/core/newsletter_campaigns.py`: `claim_one()` commits a unique UUID lease with `SELECT FOR UPDATE SKIP LOCKED`; `_preflight()` rechecks campaign and subscriber eligibility and suppression immediately before the provider call; `send()` is always outside database transactions; `_finalize()` matches the lease and rejects stale workers. Expired leases become `uncertain`, never replayed automatically, and campaign completion is recalculated after finalize, recovery, cancellation and skipped/failed results.
- `backend/core/newsletter_outbox.py`: durable, transactional enqueueing for confirmation, welcome, confirmation resend and replacement-link emails. Only token hashes and recipient hashes are stored; tokens are deterministically recomputed from database primary keys. Claim, send, retry, recovery and finalized states mirror the campaign worker and never persist addresses, raw tokens or bodies.
- `backend/core/newsletter_views.py`: subscription, confirmation, welcome, replacement and new confirmation-resend flows now enqueue outbox intents transactionally. Confirmation resend, replacement requests and subscription cooldowns are enforced. Test sends use committed claims and lease-checked finalization so interrupted attempts stay uncertain instead of being duplicated.
- `backend/core/management/commands/process_newsletter_campaigns.py` and `process_newsletter_outbox.py`: bounded, manually invoked workers with `--dry-run`, `--batch-size`, `--max-batches`, `--max-seconds`, privacy-safe counters and no scheduler, Celery, Redis or live delivery by default.
- `backend/config/settings.py`: bounded defaults for lease duration, retry attempts/backoff, 24-hour idempotency window and confirmation/replacement cooldowns. Invalid values fail configuration with a clear error.
- `backend/core/urls.py`: public `POST /api/v1/public/newsletter/resend` and protected delivery-detail/outbox-summary APIs. Status is generic to unauthenticated callers; no raw token or address appears in admin delivery details.
- `backend/tests/test_newsletter_operations.py`, `test_newsletter_subscription.py`, `test_newsletter_rich_text.py` and new `test_newsletter_reliability.py`: updated provider patch targets plus mocked coverage for outcome classification, bounded retry, stable idempotency keys, retry exhaustion, ambiguous outcomes, stale-worker rejection, expired lease recovery, campaign completion, outbox durability/recovery, test-send recovery, resend cooldown, shared budgets and dry-run commands.

## Known race

The final subscription/suppression check occurs immediately before the external provider request. A recipient can still unsubscribe in the interval between that check and provider acceptance. Without a provider-side transactional integration this race cannot be eliminated; this phase resolves it conservatively by not replaying ambiguous sends and by enforcing suppression on subsequent eligibility checks.

## Verification

- `manage.py check`: passed.
- `manage.py makemigrations --check --dry-run`: no changes detected.
- `manage.py test tests --verbosity 1`: **121 tests passed, 1 skipped** (isolated SQLite test settings).
- No live emails, credential changes, production migrations or deployments were performed.

## Verification pending / owner actions

- PostgreSQL concurrency tests are implemented in `backend/tests/test_newsletter_reliability.py` but were **not executed**: no disposable PostgreSQL instance was available. To run them, set `NEWSLETTER_TEST_POSTGRES_URL` to a disposable PostgreSQL URL (never `DATABASE_URL`) and rerun the backend suite.
- Live Resend verification was not performed. An owner with credentials and explicit approval should confirm headers, idempotency behaviour and delivery in a controlled environment.
- The public resend API exists but no UI was added, so no Studio/BFF allowlist change was needed.
