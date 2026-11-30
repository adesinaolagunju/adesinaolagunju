# Phase 20F — Newsletter privacy, retention and abuse protection

**COMPLETED WITH WARNINGS.** Newsletter retention is explicit and manually executed, suppression is preserved across cleanup and deletion, public abuse controls use privacy-preserving database-backed budgets, standards-compatible one-click unsubscribe is available, configuration is validated before any public interface renders, and CSV exports honour current admin filters with bounded streaming. All available backend and frontend checks pass. PostgreSQL concurrency execution from Phase 20E remains pending; production edge and operator configuration items are listed below.

## Implemented

- `backend/config/settings.py`: added bounded retention windows, abuse limits and export cap with explicit defaults. `NEWSLETTER_RETENTION_SUPPRESSION_DAYS=0` means suppressions are never deleted. Invalid values fail startup. Every setting has an inline comment describing its purpose and the consequence of lowering or raising it.
- `backend/core/newsletter_config.py`: new validator with stable reason codes only (no setting values, secrets or addresses in output). Requires `NEWSLETTER_ENABLED`, `RESEND_API_KEY`, a syntactically valid `DEFAULT_FROM_EMAIL`, HTTPS `NEWSLETTER_SITE_URL` and `NEWSLETTER_PRIVACY_URL` without credentials/query/fragment, non-empty `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME` and `NEWSLETTER_MAILING_ADDRESS`. No legal owner or privacy details are invented; the feature stays disabled until the operator supplies all values. Also builds verified Resend custom headers: `List-Unsubscribe: <https://…/api/v1/public/newsletter/one-click/<token>>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
- `backend/core/newsletter_views.py`, `backend/core/newsletter_campaigns.py` and `backend/core/newsletter_outbox.py`: `configured()`, `campaign_configured()` and `outbox_configured()` now share the same validation. Campaign and welcome/replacement emails carry RFC 8058 headers; confirmation/resend emails remain plain transactional consent messages.
- `backend/core/models.py` and `backend/core/migrations/0020_phase20f_privacy_retention.py`: added `NewsletterCooldown` keyed by an HMAC-derived identifier. No raw address, token or client IP is stored.
- `backend/core/newsletter_retention.py` and `backend/core/management/commands/apply_newsletter_retention.py`: manual, bounded cleanup with dry-run as the default and destructive work only after explicit `--apply`. Deletes expired token hashes, outbox rows, campaign/test delivery records and audit records in small committed batches under a time budget. Unconfirmed subscribers older than the configured window are either deleted or anonymized (when delivery rows still reference them) and a privacy suppression is always created first so the address cannot be mailed without fresh consent. Suppression cleanup is opt-in, runs last, and never removes a suppression while a subscriber row for that address exists. Rate buckets and cooldowns are pruned as operational data, not personal data.
- `backend/core/management/commands/check_newsletter_config.py`: privacy-safe configuration preflight. Output contains only reason codes such as `privacy_url_invalid` or `sender_name_missing`; `--strict` exits non-zero for automation.
- `backend/core/newsletter_views.py`: per-address subscribe, confirmation-resend and replacement-link cooldowns; bounded token verification per token and per client; configurable shared/per-client/per-address/per-token hourly budgets; and trusted client identification that ignores arbitrary `X-Forwarded-For`/`X-Newsletter-Client-Id` headers unless the caller authenticates with `INTERNAL_AUTH_SECRET`. Otherwise the socket peer address is hashed. All budgets are shared and database-backed, so multiple workers do not get independent limits.
- `backend/core/newsletter_views.py`: `POST /api/v1/public/newsletter/one-click/<token>` implements RFC 8058. It requires an `application/x-www-form-urlencoded` body containing `List-Unsubscribe=One-Click`, verifies the token, and applies immediate idempotent suppression. A `GET` (mail-client link preview or crawler) returns a minimal noindex page and never changes state. The same `apply_unsubscribe()` helper backs the website unsubscribe endpoint, so suppression is shared.
- `backend/core/newsletter_views.py`: `filter_subscribers()` is shared by the private list and CSV export. Exports stream in bounded chunks, stop at `NEWSLETTER_EXPORT_MAX_ROWS`, preserve `csv_safe()` spreadsheet-formula protection, apply current status/search/date/sort filters, and send `private, no-store` and `noindex` headers.
- `frontend/lib/newsletter.ts`, `frontend/app/api/newsletter/[action]/route.ts`, public newsletter pages, `frontend/components/public/shell.tsx` and `frontend/app/robots.ts`: the public form/link/token actions only render when server-side validation passes; disabled state shows a plain unavailable message. The BFF allowlists actions, checks origin and JSON content type, caps request bodies at 2 KiB, never forwards arbitrary forwarded headers, and sends an authenticated HMAC-derived client id to the backend. Newsletter routes are `noindex`, excluded from `robots.txt`, and are not included in navigation or the sitemap. No subscriber, token or address data appears in public APIs, HTML, sitemap, caches or logs.
- `backend/.env.example` and `frontend/.env.example`: documented the new setting names (no values) so operators can configure them deliberately.
- `backend/tests/test_newsletter_privacy.py`: 20 new tests covering retention dry runs, eligibility, suppression preservation and anonymization, opt-in suppression cleanup, invalid command options, forwarded-header spoofing, shared cooldowns, token limits, config validation output, generic public responses, header format, GET-preview safety, intentional POST idempotency, shared unsubscribe flows, campaign headers, filtered exports, formula protection and row caps.

## Retention settings and consequences

| Setting | Purpose | Consequence of a lower value | Consequence of a higher value |
| --- | --- | --- | --- |
| `NEWSLETTER_RETENTION_UNCONFIRMED_DAYS` | Remove abandoned pending opt-ins | Less stored personal data; more aggressive cleanup | Abandoned signups remain longer |
| `NEWSLETTER_RETENTION_TOKEN_DAYS` | Remove stale confirmation/unsubscribe token hashes | Fewer stale link artefacts | Longer token-hash audit trail |
| `NEWSLETTER_RETENTION_OUTBOX_DAYS` | Remove transactional delivery intent and attempt records | Less delivery metadata stored | Longer operational history |
| `NEWSLETTER_RETENTION_DELIVERY_DAYS` | Remove campaign/test delivery records | Less per-recipient history | Longer campaign reporting history |
| `NEWSLETTER_RETENTION_AUDIT_DAYS` | Remove administrative newsletter audit records | Less staff-action history | Longer accountability trail |
| `NEWSLETTER_RETENTION_SUPPRESSION_DAYS` | Optionally expire old suppressions (default `0` = never) | Removes proof of prior opt-out and permits future opt-in | Preserves do-not-email protection longer |

Every deletion of a subscriber leaves a suppression behind. Suppression expiry is deliberately opt-in and skips addresses that still have a subscriber row.

## Production edge and operator configuration

- Configure the production edge proxy to **overwrite** `X-Forwarded-For` with the actual peer address before traffic reaches Next.js. The BFF uses that value only as the seed for a server-secret HMAC client id; it never forwards the raw value or any other client-supplied forwarded header to Django. Django itself ignores forwarded headers and accepts a client id only when `X-Internal-Auth` matches `INTERNAL_AUTH_SECRET`.
- Apply per-client and per-IP rate limits at the edge/CDN in addition to the database-backed budgets. Suggested starting point: 60 requests/minute per client for `/api/newsletter/*`, 10/minute per client for token verification, and a strict body-size limit (2 KiB) at the edge. Tune to observed traffic.
- `INTERNAL_AUTH_SECRET` must be at least 32 characters and distinct from `SECRET_KEY` and `JWT_SIGNING_KEY`; it is already validated at startup.
- The public one-click endpoint is called directly by mail providers. Ensure the production domain is in Django `ALLOWED_HOSTS`, uses HTTPS, and is not blocked by the edge WAF. Mail clients send a form-encoded POST with `List-Unsubscribe=One-Click`.
- Supply `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME` and `NEWSLETTER_MAILING_ADDRESS` from approved owner content. Until all required values are present, `check_newsletter_config` reports reason codes and the public form stays hidden/disabled; no values are invented.
- Run `apply_newsletter_retention --dry-run`, review counts, then explicitly run `apply_newsletter_retention --apply` under operator control. No scheduler, request handler or development process invokes cleanup.

## Verification

- `manage.py check`: passed.
- `manage.py makemigrations --check --dry-run`: no changes detected.
- `manage.py test tests --verbosity 1`: **141 tests passed, 1 skipped** (isolated SQLite test settings; the skip is the gated PostgreSQL concurrency test from Phase 20E).
- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `CLOUDINARY_CLOUD_NAME=test-cloud npm run build`: passed.
- No live emails, credential changes, production migrations or deployments were performed. Live provider verification is not required for this phase.

## Verification pending / owner actions

- PostgreSQL concurrency tests from Phase 20E remain unexecuted: no disposable PostgreSQL instance was available. Set `NEWSLETTER_TEST_POSTGRES_URL` (never `DATABASE_URL`) to a disposable PostgreSQL URL and rerun the backend suite.
- Edge/WAF rate limits and `X-Forwarded-For` overwrite must be configured in production as described above; they are not provisioned by this code.
- Resend custom-header support for `List-Unsubscribe`/`List-Unsubscribe-Post` was confirmed from the current Resend documentation (Custom Headers and "Add an unsubscribe link to transactional emails", RFC 8058). No live provider verification was performed, as required.
