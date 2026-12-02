# API foundation

## Routes

- `GET /api/v1/health/live`: process liveness; also performs a best-effort `SELECT 1` keepalive against the configured database so a low-traffic hosted database still sees activity. The query result is ignored and a failure never changes the `200` response; use readiness for a strict database check.
- `GET /api/v1/health/ready`: checks the configured database with `SELECT 1`; returns a generic 503 error when unavailable. It reveals no database details. Consider restricting health access at the deployment edge if readiness status is sensitive.
- `GET /api/v1/schema`: OpenAPI JSON.
- `/api/v1/public/profiles` and `/api/v1/public/profiles/<slug>` provide filtered profile list, search and detail. `/api/v1/admin/auth/` contains internal-only login, refresh, logout, me, revoke-all, security, session-revoke, and two-factor setup/enable/disable/recovery-code endpoints; `/api/v1/admin/profiles/<id>` provides protected preview and update. See `docs/admin-auth.md`, `docs/security-recovery.md`, and `docs/content-domain.md`. Private endpoints are intentionally excluded from the public OpenAPI schema.
- Same-origin Next.js `GET /api/health/live` and `/api/health/ready` forward only those two allowlisted operations. Other paths are not forwarded. The server-side client has a three-second timeout, disables caching and redirects, validates upstream health payloads, and returns generic errors.
- Internal superuser media list/upload/delete and their allowlisted Next.js BFF routes are documented in `docs/media-library.md`.
- Public approved identity and media settings use `/api/v1/public/site-settings/<profile-slug>` and the same-origin `/api/site-settings/<profile-slug>`; see `docs/design-system.md`.
- The settings response also includes published navigation keys and safe public social links; see `docs/public-shell.md`.
- Internal Studio overview and profile create/list/detail/update endpoints and their BFF routes are documented in `docs/admin-studio.md`.
- Published biography and identity sections, plus protected identity CMS endpoints, are described in `docs/identity-cms.md`.
- Public career/résumé/PDF endpoints and protected career CRUD/import endpoints are described in `docs/career.md`.
- Public portfolio listing/detail endpoints, protected project/technology CRUD and preview endpoints, and their allowlisted Next.js BFF routes are described in `docs/portfolio.md`.
- Public writing taxonomy/article endpoints, paginated public article reading and archives, protected article/category/tag CRUD and rich-text publishing workflow endpoints (draft, publish, autosave, preview, revisions, restore), their privacy headers and allowlisted Next.js BFF routes are described in `docs/writing.md`.
- Public gallery and protected gallery management endpoints are described in `docs/gallery.md`; gallery Studio functionality remains incomplete.
- Initiatives, teaching resources, speaking and media appearance endpoints are described in `docs/professional.md`.
- Influence and service publication and Studio endpoints are described in `docs/influences-services.md`.
- The bounded public homepage aggregate is described in `docs/homepage.md`.
- Contact submission, private inbox, notification retries and rate-limit limitations are described in `docs/contact.md`.
- Aggregate analytics, the public privacy summary, privacy settings and the sanitized administrative audit log are described in `docs/analytics-privacy.md`.
- Backup, restore, read-only media reconciliation, CSP/header and deploy-check responsibilities are described in `docs/backup-restore.md` and `docs/security-recovery.md`.

Django admin remains enabled only in debug mode and is absent from production URL configuration.

API errors have `error.code`, `error.message`, `request_id` and a UTC `timestamp`. Each Django request gets a newly generated UUID and `X-Request-ID`; inbound IDs are not trusted. The BFF uses generic errors, and only forwards a syntactically valid upstream request ID; BFF-generated errors may not have one. No secrets or upstream exception messages should be included.

## Conventions

DRF defaults to authenticated access and page-number pagination (20 items). Explicitly use `core.permissions.PublicReadOnly` for public read-only views and `core.permissions.IsSuperuser` for future admin operations. Backend permissions remain authoritative; do not rely on the BFF for authorization. Public health views are explicitly unauthenticated and implement only GET. Future serializers should declare fields explicitly, validate all writable inputs, mark server-managed fields read-only, and annotate OpenAPI responses and error contracts. Times use UTC (`USE_TZ=True`).

## Schema and types

After changing the API, regenerate types and review the diff:

```sh
PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-schema-only backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/api-schema.json
cd frontend
npx openapi-typescript /tmp/opencode/api-schema.json -o lib/schema.generated.ts
```

Use a safe local environment; schema generation does not require a database connection. `lib/api.ts` imports the generated health type and checks the actual payload at runtime.

For the isolated integration smoke test, build the frontend and run from the repository root:

```sh
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_bff.py
```

The smoke test starts local ephemeral Django and simulated upstream servers plus Next on port 13029, disables dotenv loading, and never uses the configured PostgreSQL database. It tests real Next-to-Django liveness, readiness failure, allowlisting, malformed response and timeout. It requires port 13029 to be free.
