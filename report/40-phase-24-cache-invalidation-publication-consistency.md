# Phase 24 — Cache invalidation and publication consistency

**PARTIALLY IMPLEMENTED. Gate: BLOCKED for the full Phase 24 acceptance criteria.** The existing request-time `no-store` publication readers are preserved; an authenticated Studio BFF now requests best-effort local revalidation after successful publication-related mutations. Isolated backend publication/scheduling tests and the existing real-stack BFF authentication regression pass. Durable replay protection, persistent retries/audit, full cross-path lifecycle verification and multi-instance/cache/CDN coordination are not implemented or verified. No production configuration, content or database was changed.

## Scope and implementation

- `frontend/lib/public-revalidation.ts` defines fixed public path patterns and reserved tags for profile, identity, career, portfolio, article, gallery, professional/editorial content, slug redirects, homepage, search, sitemaps and feeds. After a successful eligible BFF write it calls `revalidatePath` and `revalidateTag(tag, { expire: 0 })`, retrying each thrown call once synchronously. It logs only a generic request or failed-path count; no credentials, body, slug or personal data is logged.
- `frontend/lib/studio-proxy.ts` invokes that helper only after an upstream successful non-GET response on a recognized publication-related admin path. Existing BFF callers still enforce their existing session, origin and CSRF checks; backend authorization remains authoritative. Newsletter and contact mutations are not publication invalidations.
- Public data fetching remains request-time `no-store`; the reserved tags are **not attached to a new shared data cache**. This intentionally avoids introducing stale public or private content while invalidation delivery is incomplete. Admin and preview paths remain private/no-store.
- `backend/tests/test_publication_consistency.py` uses an isolated SQLite database and two separate Django test clients to exercise article draft, publication, edit, archive and scheduled time transitions across backend detail, listing and discovery responses; it also checks selected response cache headers.
- `docs/publication-consistency.md` records safety boundaries, reserved tags and the work required before enabling shared caching.
- No migration, dependency, endpoint or environment-variable name was added. The local BFF revalidation is not an externally callable signed webhook.

## Cache and publication behavior

On the next successful request, the current backend public managers evaluate approval, publication state and `publish_at`. A scheduled article can appear on the first request after its scheduled time without a worker. The isolated test simulated the clock before and after that time; this is not a wall-clock load test or a bound for already-open browser tabs, client-side router caches, proxies or CDNs.

Next.js documentation in the installed package states that route-handler `revalidatePath` marks a path for revalidation on its next visit and `revalidateTag` with `{ expire: 0 }` avoids serving stale tagged data. The Phase 24 tags currently reserve names and are expired on BFF writes but **do not prove tag-based caching is operating**, because these public reads are intentionally uncached.

The helper is local, synchronous and best effort. It has no commit-coupled event outbox, replay-resistant event identity, durable retry queue or durable invalidation audit. Direct backend writes, some media operations and other Next.js instances can bypass it. Console logs are operational diagnostics, not a durable audit trail. A successful backend write is not rolled back if invalidation throws. Existing content audit events are separate and do not prove invalidation delivery.

## Files changed

- `frontend/lib/public-revalidation.ts` (new).
- `frontend/lib/studio-proxy.ts`.
- `backend/tests/test_publication_consistency.py` (new).
- `docs/publication-consistency.md` and this report.

## Verification

Commands were run from the repository root unless noted. Environment values are redacted, including synthetic test-only values, to meet the environment-name-only reporting requirement; executable names and arguments are shown.

```text
DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 167 tests in 22.868s
OK (skipped=4)
```

The four skips are existing PostgreSQL-only newsletter and search tests; they were not rerun or claimed as passed. Targeted `tests.test_publication_consistency --verbosity 2` passed two tests. Those tests use two independent Django clients, **not** two authenticated browser sessions.

From `frontend/`:

```text
npm run lint
> eslint

npm run typecheck
> tsc --noEmit --incremental false

CLOUDINARY_CLOUD_NAME=<synthetic fixture name> npm run build
✓ Compiled successfully in 9.3s
✓ Generating static pages using 3 workers (71/71) in 3.6s
```

The existing isolated real Django + production Next.js regression was also run:

```text
PYTHONDONTWRITEBYTECODE=<enabled> PYTHONPATH=<backend path> backend/venv/bin/python backend/tests/integration_auth.py
BFF origin, CSRF, login, profile/settings/identity/career/portfolio/writing publication, confidential redaction, rich-text studio workflow (draft/autosave/publish/schedule/preview/revisions/restore), conflict, offline degradation, rich-text safety, PDF, import validation, mocked media and logout: passed.
```

This regression checks existing BFF and publication behavior with an isolated fixture; it does **not** assert invalidation delivery, retry/audit, cache hits or feed freshness. There is no frontend npm test script. No UX screenshots were produced because this phase adds no visible UI.

## Security and unverified requirements

- The BFF path allowlist and fixed invalidation paths do not include untrusted slugs or tokens. The helper is not a public route. Repeating the fixed invalidations is harmless, but this is **not replay protection** for a signed event.
- Scheduled publication is verified only in the Django API test, not in Next.js pages or feeds over real elapsed time. Publish/edit/unpublish was not verified end-to-end across every page, homepage, search, sitemap and RSS/JSON feed.
- Failure injection for invalidation, durable retry/audit, two authenticated browser sessions, direct backend writes, slug changes, deletion, and stale private-content cache leakage were not tested end-to-end. No production CDN, shared cache, multi-instance or PostgreSQL concurrency check was performed.
- The current `no-store` approach has no new TTL fallback because it does not add a shared content cache. If a CDN, browser, deployment platform or future code caches these responses, that infrastructure needs its own explicit privacy-safe hard-expiry and invalidation policy; this phase does not guarantee it.
- `revalidatePath`/`revalidateTag` calls were exercised indirectly by the existing BFF regression but their actual per-path delivery, retry logs and tag semantics were not separately asserted. No durable audit or event delivery was implemented.

## Owner actions and rollback

Complete a commit-coupled, authenticated and replay-safe invalidation design with durable audit/retries and coverage of direct backend writes before enabling shared caching. Test all publication transitions, old/new slugs, scheduled times, failed delivery, two browser sessions and private/unpublished data. Configure shared cache/tag invalidation and CDN purges where multiple instances or edge caching are used. See `docs/publication-consistency.md`.

To roll back, revert only the four Phase 24 files listed above, preserving the previous uncommitted work. No database migration or rollback is required. No commit, push, deployment, production migration, credential change, live email or production-data modification was performed.
