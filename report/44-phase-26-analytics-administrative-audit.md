# Phase 26 — Privacy-conscious analytics and administrative audit

**Gate: PASS for Phase 26.** Aggregate analytics, privacy controls, and a sanitized administrative audit trail are implemented and verified with isolated data. No production data, secrets, deployments, or live emails were used. Prior Phase 24B and Phase 25 limitations remain unresolved and are not marked complete by this gate.

## Scope

- Backend: daily aggregate-only analytics, strict path/event allowlists, transient bot filtering, retention, privacy settings, public policy API, and a bounded audit hook for admin mutations.
- Frontend: first-party page-view beacon, same-origin ingest BFF, Studio analytics/audit dashboard with real date ranges and charts, Studio privacy settings, and a public privacy policy generated from the actual backend configuration.
- Verification: aggregation, retention, unauthorized access, PII absence, missing-secret state, zero-data state, lint, typecheck, schema validation, migration consistency, full Django suite, production build, whitespace check, and isolated browser evidence.
- No seeding or mocking of metrics was performed. Dashboard values shown in screenshots are zero because the temporary database contained zero events.

## Files changed or added

### Backend

- `backend/core/models.py`: added `AnalyticsDaily`, `AdminAuditEvent`, and singleton `PrivacySettings`.
- `backend/core/analytics.py`: aggregation, allowlist, bot filtering, metadata sanitization, privacy snapshot, and explicit retention helpers.
- `backend/core/analytics_views.py`: public ingest/policy views and protected analytics, audit, and privacy views.
- `backend/core/auth_views.py`: one bounded audit hook on the common `ProtectedView` mutation gate.
- `backend/core/urls.py`: registered public and admin routes.
- `backend/config/settings.py`: analytics settings and isolated error logging.
- `backend/.env.example`: documented new environment variable names.
- `backend/core/management/commands/apply_analytics_retention.py`: opt-in bounded cleanup command.
- `backend/core/migrations/0024_phase26_analytics_audit.py`: new tables and constraints.
- `backend/tests/test_analytics.py`: eight focused tests.
- `docs/api.md`, `docs/analytics-privacy.md`: route and boundary documentation.

### Frontend

- `frontend/app/api/analytics/route.ts`: same-origin, allowlisted ingest BFF.
- `frontend/components/public/analytics-beacon.tsx`, `frontend/components/public/shell.tsx`: one aggregate page-view event per public path navigation; footer privacy link.
- `frontend/lib/public-privacy.ts`, `frontend/app/(public)/privacy/page.tsx`: request-time policy from real backend state.
- `frontend/lib/analytics.ts`: shared response types.
- `frontend/app/(admin)/admin/(studio)/analytics/page.tsx`: date range, daily views chart, top public articles/projects, totals, and audit table.
- `frontend/app/(admin)/admin/(studio)/privacy/page.tsx`: owner controls for collection and retention.
- `frontend/app/(admin)/admin/(studio)/dashboard/page.tsx`, `frontend/components/admin/studio-shell.tsx`: navigation links.
- `frontend/app/api/studio/[resource]/route.ts`: allowlisted `analytics`, `audit`, and `privacy` proxy resources.
- `frontend/.env.example`: documented the ingest secret name.
- `report/assets/phase-26/*.png`: isolated browser evidence.

## Migration and dependencies

- New migration: `core/0024_phase26_analytics_audit.py`. It creates three tables and constraints only; no data migration and no production migration was applied.
- No new Python or npm dependency was added. Existing Django, DRF, Next.js, and ESLint tooling were used.
- Environment variable **names** only: `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`, `ANALYTICS_RETENTION_DAYS`, `ANALYTICS_AUDIT_RETENTION_DAYS`. The frontend also reads `ANALYTICS_INGEST_SECRET`; both must be configured with the same value for the beacon to record. Verification used existing names `DATABASE_URL`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_AUTH_SECRET`, and `CLOUDINARY_CLOUD_NAME`; no values are reproduced here.

## API and routes

- `POST /api/v1/public/analytics/event`: exactly `event` and `path`, JSON, max 4096 bytes. Requires a dedicated secret. Returns 204 for accepted/filtered events and 503 when not configured.
- `GET /api/v1/public/privacy`: actual processing summary; `no-store`; reveals only a boolean for ingest configuration, never the secret.
- `GET /api/v1/admin/analytics?days=7|30|90`: daily series, totals, and top five public articles/projects from recorded `page_view` rows. `available` reports report reachability; `has_data` reports whether any page views exist.
- `GET /api/v1/admin/audit?days=...&page=...&action=...&actor=...`: paginated sanitized audit records.
- `GET|POST /api/v1/admin/privacy`: read/update collection and retention settings; updates are audited.
- `POST /api/analytics`: same-origin BFF that forwards only allowlisted events and the transient user-agent used for bot filtering.
- `GET|POST /api/studio/analytics`, `GET /api/studio/audit`, `GET|POST /api/studio/privacy`: allowlisted Studio BFF routes; mutations require the existing CSRF check.

## Screenshots

Captured with headless Chrome against a temporary SQLite database and a synthetic superuser. The Django database was empty of analytics events, so the dashboard genuinely shows zero data.

- `report/assets/phase-26/privacy-policy.png` — public policy showing aggregate-only processing and external analytics disabled.
- `report/assets/phase-26/analytics-zero-data.png` — Studio analytics showing zero views and the explicit zero-data message, not an unavailable report.
- `report/assets/phase-26/privacy-settings.png` — owner privacy settings with bounded retention values.

No production content or seeded metrics appear in these images. The temporary server processes and database are outside the repository and were stopped after capture.

## Evidence

Commands were run from the repository root unless noted. Synthetic keys/cloud names were used; `DATABASE_URL` was unset for isolated backend commands.

```text
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected.

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests.test_analytics --verbosity 1
Ran 8 tests in 0.544s
OK

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 181 tests in 36.315s
OK (skipped=4)

PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-schema-only backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase26-api-schema.json
passed; Phase 26 endpoints are intentionally excluded from OpenAPI.

git diff --check
passed (tracked diff only).
```

The four skipped tests are the existing PostgreSQL-only newsletter/search tests and are not claimed as passed.

From `frontend/`:

```text
npm run lint                                      # passed
npm run typecheck                                 # passed
env -u DATABASE_URL CLOUDINARY_CLOUD_NAME=test-cloud npm run build
# compiled successfully; generated 75/75 static pages
```

Focused test coverage confirms: repeated events become one daily count; bot, invalid path, invalid event, and malformed payloads are not recorded; requests without the ingest secret are rejected; disabling collection stops aggregation; missing backend configuration is reported as inactive; unauthorized admin reads fail; a mutation produces an actor/action/object/timestamp record with only allowlisted metadata; the public policy contains no raw event data; only published articles/projects are ranked; retention supports bounded dry-run and apply.

A trial regeneration of OpenAPI types differed only in pre-existing phase-22b classification/formatting entries, with no Phase 26 endpoints. `frontend/lib/schema.generated.ts` was left unchanged.

## Security and privacy

- `AnalyticsDaily` has no field for IP, user-agent, cookie, visitor ID, or payload. The user-agent is read transiently for bot filtering and discarded.
- Paths are strictly allowlisted; query strings, fragments, traversal, and private/admin paths are rejected. Event types and body size are bounded.
- The dedicated ingest secret is compared in constant time by Django. Only a boolean configuration signal is public.
- Admin audit rows contain actor, action, object type, bounded object ID, timestamp, and allowlisted scalar metadata only. Request bodies, passwords, and arbitrary query values are not copied.
- The audit hook covers the common `ProtectedView` mutation gate, including authenticated failures. Audit storage failure is logged generically and does not roll back a completed content mutation.
- Public policy and analytics responses use `no-store`; Studio responses use `private, no-store`. Backend authorization remains authoritative; BFF routes add same-origin and CSRF checks.
- External analytics constants remain disabled with no provider integration, cookie, or fingerprinting.

## Owner actions and limitations

1. Configure `ANALYTICS_INGEST_SECRET` in both backend and frontend before expecting page-view counts. The public snapshot can only report backend configuration; a missing frontend secret results in zero recorded events rather than an error.
2. Decide whether first-party aggregate collection should remain enabled. There is no consent gate in this phase; the owner can disable collection in Studio and the public policy reflects the active state.
3. Review the public policy wording and run `apply_analytics_retention --dry-run`, then `--apply` with an explicit batch size only when deletion is approved. Deletion is never automatic.
4. Bot filtering is header-based and best-effort; it is not a security control. Anonymous failed admin requests are not persisted because no authenticated actor exists for the audit foreign key.
5. Metrics are daily counts by allowlisted path and event, not unique visitors or sessions. They cannot be joined to a person.
6. Prior limitations remain: Phase 24B has no durable publication-event processor and shared caching must remain disabled; Phase 25 import/editorial approval work remains partial. This report does not close those gates.

## Rollback

With authorization, remove the Phase 26 source files, tests, docs entry, screenshots, and migration `0024_phase26_analytics_audit.py`, then restore the modified files from the pre-phase tree. Do not drop a migrated production table without a reviewed backup and explicit approval. No production data was changed by this phase; preserve all existing uncommitted work, credentials, and Git configuration.
