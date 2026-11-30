# Analytics and administrative audit

## Stored data

`AnalyticsDaily` stores only a calendar day, an allowlisted public path, an event type and an integer count. It has no field for IP address, user-agent, cookie, visitor identifier or raw payload. Events are filtered before aggregation when the transient user-agent header matches known automation. Paths are normalized against a strict allowlist; query strings, fragments, traversal and private paths are rejected.

`AdminAuditEvent` stores the actor account, action, object type, bounded object identifier, timestamp and a small metadata allowlist (`status_code`, `outcome`, `revision`). Request bodies, credentials and arbitrary query values are never copied into an audit row. Audit writes are attached to the central `ProtectedView` mutation gate; if audit storage fails, the already-completed content mutation is not rolled back and the failure is logged without sensitive values.

`PrivacySettings` is a singleton that records whether first-party collection is enabled, retention windows and the last updating account.

## Endpoints

Public, unauthenticated and `Cache-Control: no-store`:

- `POST /api/v1/public/analytics/event`: accepts exactly `event` and `path` as JSON, up to 4096 bytes. Requires the dedicated ingest secret in the internal-auth header. Returns 204 for accepted, filtered or disallowed events and an explicit 503 when collection is not configured.
- `GET /api/v1/public/privacy`: reports the current processing configuration and categories not collected. It exposes only a boolean for ingest secret presence, never the secret.

Authenticated Studio endpoints, `Cache-Control: private, no-store`:

- `GET /api/v1/admin/analytics?days=7|30|90`: daily aggregate series, totals, and top five public articles/projects derived only from recorded `page_view` rows. `available` reports whether the report could be produced; `has_data` distinguishes zero recorded views from an unavailable report.
- `GET /api/v1/admin/audit?days=...&page=...&action=...&actor=...`: paginated sanitized audit records.
- `GET|POST /api/v1/admin/privacy`: read or update collection and retention settings. Updates are themselves audited.

Same-origin Next.js routes:

- `POST /api/analytics`: validates the payload and origin, then forwards only the allowlisted event to the backend with the transient user-agent header used for bot filtering. Forwarding failures do not affect the visitor.
- `GET|POST /api/studio/analytics`, `GET /api/studio/audit`, `GET|POST /api/studio/privacy`: allowlisted Studio BFF routes. Mutations require the existing CSRF check.

## Configuration

Environment variable **names** only (no values): `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`, `ANALYTICS_RETENTION_DAYS`, `ANALYTICS_AUDIT_RETENTION_DAYS`. The same ingest secret name is read by both backend and frontend; configure both before expecting the beacon to record events. External analytics constants are fixed to disabled with no provider integrated.

## Retention

Deletion is explicit and bounded. Run `apply_analytics_retention --dry-run` to review eligible rows, then `apply_analytics_retention --apply --batch-size N` to delete up to N rows from each table. Nothing is deleted automatically. Retention windows are owner-configurable in Studio within the database constraints.

## Boundaries

- First-party aggregate collection has no consent gate in this phase; the owner can disable it in privacy settings and the public policy reports the active state.
- Anonymous failed admin requests are not persisted as audit rows because there is no authenticated actor for the foreign key. Authenticated but unauthorized mutations are recorded with a client-error outcome.
- Bot filtering is header-based and best-effort. It does not store the header and is not a security control.
- Counters are per day, path and event. They cannot be joined to a person or session.
