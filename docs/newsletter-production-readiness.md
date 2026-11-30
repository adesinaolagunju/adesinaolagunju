# Newsletter production readiness

**Status: functional implementation verified; production activation readiness pending owner approval.**

This document is the operational hand-off for the newsletter built in Phases 20–20H. Functional acceptance was completed against isolated SQLite fixtures, a fake Resend transport inside the Django process, and a real Django + Next.js/BFF + Chrome stack. It did **not** verify a live Resend account, domain authentication, inbox placement, production credentials, production migrations, production workers, edge/WAF behaviour, or a production backup restore. Those items remain owner actions.

Provider `accepted` means **the provider received the message**, not that it arrived in an inbox. Treat provider dashboards, bounce/complaint reports and mailbox checks as the deliverability source of truth.

## 1. Configuration required before activation

Supply the following environment values through the deployment secret store, never through source control or browser-facing UI. The Studio Settings screen reports presence and status only; it never displays keys, addresses or values.

### Backend

| Name | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Provider credential. Required for public confirmation/welcome mail, test sends and campaigns. |
| `DEFAULT_FROM_EMAIL` | Verified sender identity used by Resend. Must be a valid address. |
| `NEWSLETTER_ENABLED` | Master flag for public subscription and transactional newsletter mail. Defaults to disabled. |
| `NEWSLETTER_SITE_URL` | HTTPS canonical site URL used for confirmation, replacement, unsubscribe and preview links. |
| `NEWSLETTER_PRIVACY_URL` | HTTPS privacy notice URL shown with the consent checkbox. |
| `NEWSLETTER_PRIVACY_POLICY_VERSION` | Version recorded with each consent. Must be non-empty. |
| `NEWSLETTER_SENDER_NAME` | Human-readable sender name recorded in campaign snapshots. |
| `NEWSLETTER_MAILING_ADDRESS` | Physical mailing address required in campaign footers. |
| `NEWSLETTER_CAMPAIGNS_ENABLED` | Additional flag required before campaign activation. |
| `NEWSLETTER_TEST_SEND_ENABLED` | Additional flag required before test delivery. |
| `NEWSLETTER_TEST_RECIPIENTS` | Comma-separated approved test inboxes. Test sends are limited to these addresses. |
| `INTERNAL_AUTH_SECRET` | Shared secret for BFF-to-backend internal auth and HMAC client identifiers. Must be at least 32 characters and distinct from `JWT_SIGNING_KEY`. |
| `NEWSLETTER_MAX_ATTEMPTS` | Maximum delivery attempts; bounded to 1–5. |
| `NEWSLETTER_RETRY_BASE_SECONDS`, `NEWSLETTER_RETRY_MAX_SECONDS` | Bounded exponential retry window. |
| `NEWSLETTER_IDEMPOTENCY_RETENTION_SECONDS` | Window in which stable provider keys are reused. |
| `NEWSLETTER_LEASE_SECONDS` | Worker claim lease; expired leases become uncertain, never blindly retried. |
| `NEWSLETTER_CONFIRM_RESEND_COOLDOWN_SECONDS`, `NEWSLETTER_REPLACEMENT_COOLDOWN_SECONDS` | Cooldowns for resend/replacement endpoints. |
| `NEWSLETTER_RETENTION_UNCONFIRMED_DAYS`, `NEWSLETTER_RETENTION_TOKEN_DAYS`, `NEWSLETTER_RETENTION_OUTBOX_DAYS`, `NEWSLETTER_RETENTION_DELIVERY_DAYS`, `NEWSLETTER_RETENTION_AUDIT_DAYS`, `NEWSLETTER_RETENTION_SUPPRESSION_DAYS` | Manual retention thresholds. Suppression retention is opt-in and never removes active addresses automatically. |
| `NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS`, `NEWSLETTER_TOKEN_VERIFY_LIMIT`, `NEWSLETTER_REQUEST_LIMIT`, `NEWSLETTER_CLIENT_LIMIT`, `NEWSLETTER_ADDRESS_LIMIT`, `NEWSLETTER_TOKEN_LIMIT`, `NEWSLETTER_EXPORT_MAX_ROWS` | Database-backed abuse and export limits. |

### Frontend / BFF

| Name | Purpose |
| --- | --- |
| `BACKEND_URL` | Internal origin of the Django API. |
| `NEXT_PUBLIC_SITE_URL` | Public origin used for the origin check on newsletter BFF mutations; must match the real site origin. |
| `INTERNAL_AUTH_SECRET` | Must match the backend value; used to sign the forwarded client identifier. |
| `NEWSLETTER_ENABLED`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS` | Local gate inputs only. The backend `GET /api/v1/public/newsletter/status` remains authoritative. |
| `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `SITE_PROFILE_SLUG` | Existing media/public-site settings needed by the campaign editor. |

All HTTPS URLs must be absolute, contain no credentials and have no query string or fragment. `check_newsletter_config` reports stable reason codes such as `disabled`, `provider_key_missing`, `from_email_invalid`, `site_url_invalid`, `privacy_url_invalid`, `privacy_version_missing`, `sender_name_missing` and `mailing_address_missing` without printing any values.

## 2. Preflight and migrations

Run these against the intended deployment target only after the owner has identified it and confirmed backups:

```bash
manage.py check
manage.py makemigrations --check --dry-run
manage.py check_newsletter_config --strict
manage.py migrate --plan
manage.py migrate
```

Newsletter schema migrations are `0013_phase20_newsletter_foundation` through `0020_phase20f_privacy_retention`. Do not apply them to `backend/db.sqlite3` as part of this hand-off. Phase 20H verification used disposable SQLite and disposable PostgreSQL targets only.

After migration, confirm `manage.py check_newsletter_config --strict` exits zero before enabling the public form. The public form stays unavailable while any validation error exists.

## 3. Workers and schedulers

Two bounded management commands perform all delivery work. Neither is called from request handlers.

```bash
manage.py process_newsletter_outbox --batch-size=25 --max-batches=4 --max-seconds=60
manage.py process_newsletter_campaigns --batch-size=25 --max-batches=4 --max-seconds=60
```

Both accept `--dry-run` and bounded overrides (`batch-size` 1–100, `max-batches` 1–20, `max-seconds` 1–300). The campaign worker additionally accepts `--campaign-id` for a controlled batch. Run each under the existing supervised scheduler at a short interval (for example every 1–5 minutes), with overlap prevention or reliance on the database claim lease. Do not run unbounded loops or multiple overlapping workers without lease awareness.

Operational rules:

- `429` is retryable within the bounded window; most other `4xx` outcomes are terminal.
- `409`, `5xx`, network failures and invalid provider responses are uncertain and are never automatically replayed.
- Interrupted workers and expired leases resolve to uncertain, not accepted.
- Manual retry is limited to definitive `provider_rejected` deliveries inside the idempotency retention window, using the original provider key. Uncertain or suppressed deliveries stay terminal.
- Test sends are also processed by the campaign worker and only to `NEWSLETTER_TEST_RECIPIENTS`.

Retention is manual only:

```bash
manage.py apply_newsletter_retention                 # default dry run
manage.py apply_newsletter_retention --apply         # explicit operator action
```

Never automate `--apply` without an owner-approved change. Review the dry-run counts first and ensure suppression records and delivery-linked consent history are preserved according to the implemented delete-or-anonymize rules.

## 4. Proxy, edge and network controls

- Terminate HTTPS at the edge and forward canonical host/proto values. Overwrite spoofable `X-Forwarded-For` and `X-Forwarded-Proto` headers; the backend only trusts forwarded client identity from the authenticated BFF via `X-Internal-Auth` plus the HMAC `X-Newsletter-Client-Id`.
- Keep `NEXT_PUBLIC_SITE_URL`, `CSRF_TRUSTED_ORIGINS` and `ALLOWED_HOSTS` aligned with the real public origin. Public BFF mutations reject mismatched origins. Admin Studio mutations additionally require the existing `/api/admin/csrf` cookie, matching `origin`, `admin_csrf` and `admin_access`.
- Apply edge/WAF rate limits at least as strict as the configured database limits, especially on subscribe, confirm, unsubscribe, replacement, resend and the public one-click endpoint. Database limits are authoritative for the application; edge limits reduce abuse before it reaches Django.
- The one-click endpoint `POST /api/v1/public/newsletter/one-click/<token>` must remain publicly reachable with its RFC 8058 headers. `GET` previews must never unsubscribe; only `POST` with `List-Unsubscribe=One-Click` applies an idempotent suppression.
- CSV export is private, `no-store` and `noindex, nofollow`, bounded by `NEWSLETTER_EXPORT_MAX_ROWS`, and uses `csv_safe()` formula protection. Keep it behind authenticated Studio access.

## 5. Backup and recovery

Before activation, confirm the deployment backup covers all newsletter tables: subscribers, tokens, outbox messages, campaigns, deliveries, test deliveries, suppressions, audits, rate-limit/client buckets and site/media references. Test a restore into an isolated environment and verify that:

- no raw confirmation/unsubscribe tokens are stored;
- suppression reasons and consent versions survive;
- delivery history remains available for audit;
- dry-run retention reports counts without deletion;
- no restore or migration touches `backend/db.sqlite3` or production data without explicit approval.

## 6. Activation checklist

1. Verify the Resend sending domain and choose an approved sender address.
2. Publish the approved privacy notice and physical mailing address.
3. Supply all backend and frontend environment values above; keep secrets out of source control and UI.
4. Confirm owner approval for production migration and backup state.
5. Run `check`, migration consistency, `check_newsletter_config --strict` and `migrate --plan`/`migrate`.
6. Run both workers with `--dry-run`, then start them under the scheduler.
7. Enable `NEWSLETTER_TEST_SEND_ENABLED`, send one approved test email through the Studio, and confirm both the provider log and the actual inbox.
8. Enable `NEWSLETTER_ENABLED` and, only when ready for broadcast, `NEWSLETTER_CAMPAIGNS_ENABLED`.
9. Send the first real campaign with an explicit recipient-count confirmation; monitor accepted, failed and uncertain states separately.
10. Keep live delivery disabled until steps 1–9 are complete and approved.

## 7. Emergency disable

To stop new subscription and delivery activity:

1. Set `NEWSLETTER_CAMPAIGNS_ENABLED`, `NEWSLETTER_TEST_SEND_ENABLED` and `NEWSLETTER_ENABLED` to false in the deployment environment, then restart/redeploy the backend and frontend so the settings take effect.
2. Pause or stop the two newsletter workers. Already queued claims will expire into an uncertain state rather than being silently replayed.
3. Do not delete subscribers or suppressions during an incident. Use the Studio suppression tools only with explicit confirmation; unsubscribe and privacy suppressions are protected.
4. Remember that messages already accepted by the provider cannot be recalled. Investigate provider and inbox reports before any re-send.

## 8. Acceptance boundary

Functional acceptance in `report/35-phase-20h-newsletter-integration-final-acceptance.md` is complete. Production activation readiness remains **verification pending** until the owner completes the live domain, credential, migration, backup, worker, edge and inbox checks in this document. No live email, production migration, commit, push or deployment was performed during Phase 20H.
