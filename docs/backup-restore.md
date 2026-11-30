# Backup and restore runbook

This runbook covers the owner-controlled database and media recovery procedure. The application does not take automatic backups, delete production rows, or change provider assets. All verification in Phase 27 used disposable local files; `backend/db.sqlite3` and any configured PostgreSQL database were not modified.

## What must be backed up

1. **PostgreSQL database** — all Django tables, including users, content models, revocable sessions, optional two-factor rows, hashed recovery codes, newsletter state, analytics aggregates, and audit events.
2. **Cloudinary media configuration and asset inventory** — the provider holds the binary objects. The database holds `public_id`, visibility, checksums, and usage links. Record the managed prefix `personal-brand/media/` and run the read-only reconciliation command before and after provider changes.
3. **Secrets/configuration** — `SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `DATABASE_URL`, Cloudinary credentials, and newsletter/analytics configuration are held privately by the owner. Back them up using the organisation's secret manager, never in the repository or a database dump.
4. **Schema version** — record the output of `python manage.py showmigrations core` with each backup.

Never place secret values in a dump filename, commit message, issue, screenshot, or this document. Environment variable **names** are safe to record; values are not.

## Scheduled backup (owner action)

Run from a trusted host with access to the production secret store. Do not paste credential values into the shell; inject them from the secret manager into environment variables.

```sh
# Verify connectivity and migration state first.
backend/venv/bin/python backend/manage.py showmigrations core

# Create a custom-format, compressed logical dump. DATABASE_URL is read from the
# owner-managed environment; nothing is printed by the application.
pg_dump --format=custom --compress=9 --file=/secure/backup/location/studio-<timestamp>.dump "$DATABASE_URL"

# Record a checksum separately and verify it.
sha256sum /secure/backup/location/studio-<timestamp>.dump > /secure/backup/location/studio-<timestamp>.sha256
sha256sum --check /secure/backup/location/studio-<timestamp>.sha256
```

Use a backup location with independent retention/access control. Test that restores work on a schedule; an unverified dump is not a recovery plan. Provider-side versioning, delay deletion, and access logs are owner/account settings and are outside application code.

## Read-only media reconciliation

The reconciliation command never deletes, uploads, or mutates records. It reports database drift and can optionally list provider drift under the managed prefix.

```sh
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.settings PYTHON_DOTENV_DISABLED=1 \
  backend/venv/bin/python backend/manage.py reconcile_media --json

# Optional: requires Cloudinary credentials; read-only list API, capped at 500
# assets per delivery type by default.
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.settings PYTHON_DOTENV_DISABLED=1 \
  backend/venv/bin/python backend/manage.py reconcile_media --json --check-provider --limit 500
```

Fields: `invalid_public_ids` (IDs outside the managed pattern), `orphan_ready_assets` (ready assets with no usage), `used_unready_assets` (pending/failed assets referenced by content), `public_delivery_mismatch` (public ready assets in an unexpected format), `missing_from_provider`, `unregistered_provider_assets`, and `provider_incomplete`. A `provider_incomplete: true` result means the cap was reached and the provider comparison is partial; increase `--limit` up to 1000 or page manually. Treat all findings as review items, not automatic deletion candidates. Existing `cleanup_media_orphans` remains a separate opt-in command and requires explicit `--execute --confirm --actor-id` before any deletion.

## Disposable restore drill

The repository includes an automated drill that creates two temporary SQLite databases under `/tmp/opencode`, migrates a source, writes marker content via the same service used by Studio, dumps it with natural keys, migrates a separate target, loads the dump, and verifies the marker. It never reads `DATABASE_URL` and never touches `backend/db.sqlite3`.

```sh
env -u DATABASE_URL PYTHONPATH=backend backend/venv/bin/python backend/tests/restore_drill.py
```

Expected result: `restore drill: passed (… backup bytes, disposable databases only)`. Temporary files are removed even on failure.

## Production restore (owner-authorized only)

A production restore is destructive and must be explicitly authorized. Use a **new** database and switch traffic only after verification; do not overwrite a live database in place.

1. Announce a maintenance window and stop background workers that write to the database. Keep the application from writing during verification.
2. Create a final pre-restore dump of the current database using the backup command above.
3. Provision an empty database and set a disposable `DATABASE_URL` pointing to it in the owner-managed environment.
4. Apply reviewed migrations: `backend/venv/bin/python backend/manage.py migrate --plan`, then `migrate`.
5. Restore the selected custom-format dump with `pg_restore --clean --if-exists --dbname="$DATABASE_URL" /secure/backup/location/studio-<timestamp>.dump`. Review chunk/role ownership options for the target platform before execution.
6. Verify: `python manage.py check`, `showmigrations core`, an expected superuser count, a representative published profile/article, one private record, session/2FA counts, and `reconcile_media --json --check-provider`. Confirm no unpublished or private fixture content appears.
7. Point the BFF at the verified database, restart Django and Next.js, and smoke-test public reads plus an admin login/session revocation. Keep the pre-restore dump until the owner signs off.

Do not run `migrate` against `backend/db.sqlite3` as part of this procedure. Do not reuse exported secret values, and do not rotate signing keys during a restore unless the owner also plans to re-enroll TOTP and invalidate all sessions.

## Limitations

- The automated drill verifies SQLite dump/load semantics only; the PostgreSQL `pg_dump`/`pg_restore` procedure must be rehearsed by the owner against a disposable PostgreSQL instance.
- Cloudinary binary recovery depends on provider versioning/retention that this application cannot control or verify.
- `reconcile_media --check-provider` is a capped read-only listing, not a complete cryptographic comparison of binary assets.
- Backup encryption, off-site replication, retention, and access review are infrastructure responsibilities and remain owner actions.
