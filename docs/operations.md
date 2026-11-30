# Operations guide

**Status: documentation only.** This guide consolidates owner-gated operating procedures for migrations, secret rotation, backups, media cleanup, email retry and content approval. It does not authorize deployment, live email, credential rotation, production migrations, production-data changes or destructive cleanup. Run commands only against the explicitly identified safe target. Never paste secret values, tokens, addresses or production dump contents into chat, logs, source or reports.

## Scope and safety

- Preserve `backend/db.sqlite3`. It is never a migration source or production database.
- Use `DATABASE_URL` only for the explicitly approved PostgreSQL target. Local disposable checks use `config.test_settings` or `config.postgres_test_settings`; the PostgreSQL test settings reject non-loopback hosts and require a separate `test_`-prefixed database.
- Back up before migration or restore. Never overwrite a live database in place. Restore into a new database, verify, then switch traffic only after explicit approval.
- Destructive maintenance commands are opt-in. `apply_*_retention --apply`, `cleanup_media_orphans --execute --confirm --actor-id` and live import/write commands require explicit owner approval and an active superuser actor where applicable.
- Keep `NEWSLETTER_ENABLED`, `NEWSLETTER_CAMPAIGNS_ENABLED` and `NEWSLETTER_TEST_SEND_ENABLED` disabled until the owner completes the newsletter activation checklist.

## Migrations

1. **Preflight (safe target only):** record `python manage.py showmigrations core`, then run `python manage.py check`, `python manage.py makemigrations --check --dry-run --noinput`, and `python manage.py migrate --plan`.
2. **Backup first:** follow `docs/backup-restore.md`. For PostgreSQL, take `pg_dump --format=custom --compress=9`, record a separate SHA-256 checksum, and verify it.
3. **Apply:** run `python manage.py migrate` only after the owner confirms the target and backup. Record the command, target class (staging/production by approved identifier, never secret URL), exit code and post-migration `showmigrations`.
4. **Verification:** run `python manage.py check --deploy` with owner-managed configuration, then smoke-test liveness/readiness, BFF health, public reads and a disposable admin session.
5. **Rollback:** application-only failures revert Vercel to the previous successful deployment and redeploy the prior reviewed Render commit. Schema failures require restoring the pre-migration dump into a new database, verifying it, and switching traffic. Django has no implicit safe reverse for production data.

## Secret rotation

Rotate secrets only with owner approval, a maintenance window and a rollback plan. Document only variable **names** and outcomes.

| Name | Purpose | Rotation note |
| --- | --- | --- |
| `SECRET_KEY` | Django signing, encrypted TOTP secrets | Independent 32+ chars. Rotation invalidates sessions and can make stored TOTP secrets unreadable; owner must re-enroll TOTP and expect sign-out. |
| `JWT_SIGNING_KEY` | Studio JWT access/refresh signing | Independent 32+ chars. Rotation invalidates active sessions. |
| `INTERNAL_AUTH_SECRET` | BFF-to-Django internal auth boundary | Must match exactly in Django and Next.js server config. Never `NEXT_PUBLIC_`. Coordinate restart/redeploy on both sides. |
| `DATABASE_URL` | PostgreSQL connection | Point only to the approved target. Changing it is a data-plane move, not a routine rotation; requires backup and verification. |
| `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL` | Contact/newsletter provider | Rotate in provider first, update secret store, redeploy, send only owner-approved test after verification. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME` | Media provider | Frontend cloud name is non-secret but must match configured cloud. Rotate API key/secret in provider; verify media reconciliation read-only before/after. |
| `ANALYTICS_INGEST_SECRET` | BFF analytics ingest | Must match Django and frontend server config. Rotate with coordinated redeploy; page views will not record while mismatched. |
| `NEWSLETTER_*` secrets/config | Newsletter delivery and policy | Keep disabled until activation checklist is complete. Changing sender/privacy/policy values may require owner review. |

Never rotate signing/internal secrets during rollback without an owner plan. Store recovery codes and new values in the owner secret manager, not in repo, screenshots or reports.

## Backups and restore

- **Backup:** `pg_dump --format=custom --compress=9 --file=/secure/backup/location/studio-<timestamp>.dump "$DATABASE_URL"`, then `sha256sum` to a separate file and `sha256sum --check`.
- **Metadata:** record `showmigrations core`, application revision, backup timestamp and checksum location. Do not record secret values.
- **Disposable restore drill:** `env -u DATABASE_URL PYTHONPATH=backend backend/venv/bin/python backend/tests/restore_drill.py`. It uses temporary SQLite files under `/tmp/opencode`, never reads `DATABASE_URL`, and never touches `backend/db.sqlite3`.
- **Production restore:** owner-authorized only. Provision a new empty database, run `migrate --plan`/`migrate`, `pg_restore --clean --if-exists --dbname="$DATABASE_URL" <dump>`, verify migrations/users/published records/private records/sessions/2FA/media reconciliation, then switch traffic.
- **Provider data:** Cloudinary binaries are provider-managed. Use `python manage.py reconcile_media --json [--check-provider --limit 500]` as a read-only inventory check. It never deletes or mutates records.

## Media cleanup

- `python manage.py reconcile_media --json` is read-only and safe for local/disposable review; `--check-provider` requires provider credentials and is capped.
- `python manage.py cleanup_media_orphans` defaults to dry run. It reports candidates only.
- Destructive execution requires explicit owner approval and: `--execute --confirm --actor-id <active-superuser-id>`. Use `--older-than-days` and review output before execution.
- Public Cloudinary assets may remain provider-accessible independent of CMS state. Cleanup does not replace provider-side deletion/versioning policy; confirm provider impact before deleting referenced or sensitive assets.

## Email retry and delivery

### Contact

- Contact messages commit before provider notification. Provider acceptance is not inbox delivery.
- Automated retry uses the same idempotency key and is refused after 23 hours to avoid duplicate sends beyond provider retention. Manual retry is available only through the private superuser inbox/BFF and should be used after reviewing provider status.
- No live contact email may be sent without owner approval, verified sender/receiver configuration and approved content.

### Newsletter

- Keep delivery disabled until `docs/newsletter-production-readiness.md` is complete. Required checks: `check_newsletter_config --strict`, migration plan/apply on approved target, backup, edge/WAF limits, worker supervision and approved test recipient.
- Workers: `process_newsletter_outbox` and `process_newsletter_campaigns` accept `--dry-run` and bounded batch/time options. Do not run overlapping uncontrolled loops.
- Provider outcomes: `429` retryable within bounds; most `4xx` terminal; `409`/`5xx`/network/invalid responses uncertain and never auto-replayed. Manual retry is limited to definitive `provider_rejected` deliveries inside the idempotency window.
- Retention: `apply_newsletter_retention` defaults to dry run; `--apply` is explicit and owner-approved. It preserves suppressions according to implemented rules.

## Content approval

- Public visibility requires the publication gate: `status='published'`, `approved=True`, `publish_at <= now`, and required parent visibility/consent gates. Draft, archived, unapproved, future-dated, private, confidential, or consent-missing records must remain non-public.
- Before publishing, confirm owner-approved identity, dates, media rights/consent, confidential flags, canonical overrides, `noindex` flags, and contact/newsletter copy. Do not invent facts, dates, metrics, testimonials or endorsements.
- Imported Phase 25 material remains blocked until owner-supplied evidence and approval exist. Biography review drafts are private/unapproved until explicit owner approval.
- Public media URLs are independently accessible; never use public media for confidential assets.
- Studio audit trail records actor/action/object/bounded metadata only. Review audit and analytics privacy settings before enabling production collection.