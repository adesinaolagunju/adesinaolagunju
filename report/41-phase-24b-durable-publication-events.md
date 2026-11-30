# Phase 24B — Durable publication event foundations

**PARTIALLY IMPLEMENTED. Gate: BLOCKED for Phase 24B completion.** A transaction-coupled publication event model and aggregate status command are implemented for ordinary `Publication.save()` calls. The signed delivery endpoint, persistent replay protection, processor, durable attempt audit, scheduled-transition detection and full-stack lifecycle verification are **not implemented**. The event table must not be treated as an authoritative invalidation delivery mechanism, and shared caching remains disabled.

## Implemented

- `backend/core/models.py`: added `PublicationInvalidationEvent` with UUID, content type/identifier, event type, old/new slugs, revision, categories, creation time, status, attempts, retry/lease fields, completion time, sanitized failure code and due/lease indexes. No complete publication body, credential or administrative payload is stored.
- `Publication.save()` now wraps the ordinary model save and event creation in the same database transaction. An event is created when the previous or resulting saved record is published and approved with a publication time. Obvious `is_private`/`is_confidential` records and gallery entries without consent or a ready public image are excluded. Draft-only saves do not create events. Previously and currently relevant slugs are captured for ordinary slug updates.
- `backend/core/migrations/0023_phase24b_publication_events.py` creates the event table and indexes. It was applied only to isolated test databases; no production migration or `backend/db.sqlite3` access occurred.
- `backend/core/management/commands/publication_event_status.py` reports aggregate event counts and oldest pending age without printing content, slugs or credentials. It does not process, retry or delete events.
- `backend/tests/test_publication_events.py` covers a direct model-save publication and slug change, archive transition, transaction rollback, a confidential project and aggregate status output.
- Updated `docs/publication-consistency.md` with the partial outbox and explicit operational limitations. Existing request-time `no-store` reads and best-effort BFF revalidation remain unchanged.

## Mutation and lifecycle coverage

| Requirement | Status |
| --- | --- |
| Ordinary saves of models inheriting `Publication` | Implemented, with transaction-coupled event creation for relevant saved state. Coverage is not proof of all public relationships or mutation paths. |
| Draft-only save | No event; an approved published/scheduled save creates an event. |
| Slug changes on ordinary saves | Old/new values recorded when the corresponding state is relevant; no invalidation is delivered. |
| Rollback | Verified for a profile save and event in an outer transaction. |
| Direct model deletion, queryset deletion, `update`, `bulk_create`, `bulk_update`, raw SQL, M2M and non-`Publication` related/media mutations | Not comprehensively covered. |
| Scheduled transition at `publish_at` | Not detected as a separate event. A future approved publication can produce an event when saved, but no processor schedules or dispatches it. Existing request-time publication checks remain in place. |
| Authenticated signed endpoint, request integrity and nonce validation | Not implemented. |
| Durable multi-instance replay receipts and idempotent acknowledgements | Not implemented. |
| Claim/execute/finalize processor, lease recovery, backoff, retry exhaustion, operational attempt audit and retention | Not implemented. Event fields alone do not provide these guarantees. |
| Old/new URL invalidation, CDN or cross-instance propagation | Not implemented. |

Events are currently left pending: there is no consumer or bounded cleanup. Deploying this partial outbox would accumulate records. It must not be used to justify enabling shared caching, and a successful event insert does not mean invalidation succeeded.

## Verification

Commands below were run from the repository root unless stated. Synthetic environment values are redacted to satisfy the environment-name-only reporting requirement; executable names and arguments are preserved.

```text
DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 170 tests in 42.520s
OK (skipped=4)
```

The four skips are existing PostgreSQL-specific newsletter and search tests; they were **not** executed or represented as passed in this phase. There are no Phase 24B PostgreSQL concurrency tests yet. Earlier targeted `tests.test_publication_events` passed two tests before the aggregate-status/privacy test was added; all three ran in the final full suite.

From `frontend/`:

```text
npm run lint
> eslint

npm run typecheck
> tsc --noEmit --incremental false

CLOUDINARY_CLOUD_NAME=<synthetic fixture name> npm run build
✓ Compiled successfully in 2.2s
✓ Generating static pages using 3 workers (71/71) in 5.9s
```

The existing isolated authentication integration was also run after the event model and save changes:

```text
PYTHONDONTWRITEBYTECODE=<enabled> PYTHONPATH=<backend path> backend/venv/bin/python backend/tests/integration_auth.py
BFF origin, CSRF, login, profile/settings/identity/career/portfolio/writing publication, confidential redaction, rich-text studio workflow (draft/autosave/publish/schedule/preview/revisions/restore), conflict, offline degradation, rich-text safety, PDF, import validation, mocked media and logout: passed.
```

That existing harness is not the requested new full-stack invalidation lifecycle test and does not verify event delivery or feed invalidation. `git diff --check` passed for tracked changes. There is no existing frontend npm test script.

## Full-stack verification matrix

- Existing no-store publication behavior and the prior BFF authentication regression: **verified only to the extent covered by the existing harness**.
- Two independent authenticated browser sessions plus a separate visitor, old/new slug navigation, page/list/home/search/feed/knowledge lifecycle, invalidation failure injection and retry: **not run**.
- Signed requests, invalid signatures/timestamps, reused nonces, legitimate retry, concurrent receipt processing, partial invalidation and durable audit: **not implemented or tested**.
- PostgreSQL concurrency and multi-instance/CDN propagation: **not tested**.
- Private content protection in shared caches: no shared cache was added; comprehensive stale-cache testing remains pending.

## Configuration, operations and rollback

No new endpoint, signing secret, scheduler or environment-variable name was introduced. Existing isolated checks used `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `PYTHONPATH`, `PYTHONDONTWRITEBYTECODE` and `CLOUDINARY_CLOUD_NAME`.

Before production use, implement and test the missing authenticated, replay-safe event delivery, durable claims/retries/audit and retention; inventory every mutation and deletion path; add PostgreSQL concurrency tests and the requested real-stack lifecycle harness. Define deployment-specific shared-cache and CDN invalidation before enabling any shared cache. No production scheduler was activated.

Rollback only Phase 24B files and migration 0023. Reversing an applied migration deletes outbox records and requires database-owner approval and a backup. No commits, pushes, deployments, production migrations, credential changes, live email or production-data modifications were performed.
