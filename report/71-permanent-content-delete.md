# 71 — Permanent Studio content deletion

**Status:** Completed with warnings (browser verification and a fully green suite are pending)
**Date:** 2026-12-02
**Scope:** Studio content deletion across identity, career, portfolio, writing, gallery, professional, editorial and social links. No deployment, no production data changes, no migration, no `.env` changes, no secrets printed. Profiles remain archive-only as agreed.

## What changed

### Contract

Existing content `DELETE` endpoints now accept an explicit permanent-delete request:

```json
{
  "expected_revision": 3,
  "permanent": true,
  "confirm": true
}
```

- Both `permanent` and `confirm` must be truthy; otherwise the request is rejected with HTTP 400.
- `expected_revision` remains mandatory and must match the locked row; a mismatch returns HTTP 409.
- A request without `permanent` keeps the existing **Archive** behaviour. Archive is never silently converted into a hard delete.
- No status restriction: draft, published and archived items can be permanently deleted after confirmation.

### Backend

- Added `backend/core/delete_services.py`:
  - `permanent_requested(request)` validates the explicit flags.
  - `delete_permanently(...)` locks/checks the revision, removes `MediaUsage` rows for that content item, hard-deletes it, writes a `ContentAudit` `deleted` event, and converts `ProtectedError`/`RestrictedError` into a clear `DeleteBlocked` response.
  - Underlying `MediaAsset` rows are never deleted; only the content-to-media usage links are removed.
- Added `DeleteBlocked` (`HTTP 409`, code `delete_blocked`) in `backend/core/errors.py` with a readable message listing the protecting content types.
- Wired permanent deletion into:
  - `backend/core/identity_views.py` — identity sections.
  - `backend/core/career_views.py` — organizations, education, experiences, skill groups, skills and credentials.
  - `backend/core/portfolio_views.py` — projects and technologies.
  - `backend/core/article_views.py` — articles, categories and tags.
  - `backend/core/gallery_views.py` — entries and album/category/tag taxonomies.
  - `backend/core/professional_views.py` — initiatives, programmes, teaching, speaking and media.
  - `backend/core/influences_views.py` — influences and services.
  - `backend/core/content_views.py` — social links.
- Added the previously missing `DELETE` handler on `GalleryAdminTaxonomyDetail` (archive by default, permanent on request).
- Wrapped affected DELETE handlers in `transaction.atomic` so `select_for_update()` is always evaluated inside a transaction.
- Profiles are intentionally not hard-deletable; their existing archive flow remains.

### Frontend

- Added `frontend/components/admin/permanent-delete.tsx`: a reusable dialog that requires typing **DELETE** before the destructive request can be sent. It sends `permanent: true` and `confirm: true` with the item revision.
- Added **Delete permanently** actions alongside **Archive** in:
  - career editor,
  - portfolio projects and technologies,
  - writing list and article editor,
  - gallery entries and gallery taxonomies,
  - professional editor,
  - editorial editor,
  - identity sections,
  - social links.
- Writing article editor now includes a discoverable **Manage categories and tags** section with permanent deletion for categories/tags.
- Updated archive confirmation copy where it previously said items could not be permanently deleted.
- `frontend/lib/studio-client.ts` now reads nested `error.message` responses, so `delete_blocked` messages reach the editor.

## Delete-blocked behaviour

The backend returns HTTP 409 with `error.code = "delete_blocked"` when a `PROTECT` relation still references the item. Examples:

- an organization referenced by education, experience or credentials;
- a skill group referenced by skills;
- a category referenced by articles;
- an album/category referenced by gallery entries;
- an initiative referenced by programmes;
- a programme referenced by teaching resources.

The editor shows the message asking the owner to remove or reassign the dependent content first. The failed delete is transactional; no partial deletion or audit event is left behind.

## Tests

A disposable PostgreSQL 18 cluster was initialised under `/tmp/opencode` (loopback port `55432`, trust auth, separate test database names), then removed after the runs. No shared or production database was used.

- `backend && ... manage.py test tests.test_permanent_delete -v 2` — **7 tests passed**:
  - archive remains the default;
  - permanent delete requires `permanent` + `confirm`;
  - stale revisions return 409 and leave the row intact;
  - identity hard delete writes a `deleted` audit event;
  - career organization is blocked until education is removed;
  - project/technology deletion succeeds;
  - article cover `MediaUsage` is removed while the asset remains;
  - category deletion is blocked until the article is removed;
  - gallery album is blocked until the entry is removed;
  - gallery entry usage cleanup and album deletion;
  - gallery taxonomy archive default and permanent deletion for albums/categories/tags;
  - initiative/programme protection and deletion;
  - influence and social-link deletion.
- `backend && ... manage.py test tests.test_identity tests.test_social_contact tests.test_publication_events -v 2` — **14 tests passed**.
- `backend && ... manage.py test tests.test_ci_permissions -v 2` — **1 test passed** after updating the mutation-endpoint count from 68 to 74.

## Validation

- `backend && ./venv/bin/python -m py_compile ...` — pass for every changed backend file and test.
- `backend && ... manage.py check` with placeholder settings — pass, no issues.
- `backend && ... manage.py makemigrations --check --dry-run` — no changes detected; no migration required.
- `frontend && npx tsc --noEmit` — pass.
- `frontend && npx eslint ...` on every changed frontend file — pass.

## Warnings and pre-existing issues

- Full-suite result is **not green** in this worktree:
  - 39 errors come from test modules whose `setUp` calls `SiteSettings.objects.create(...)` after `create_profile()` has already created the one-to-one `SiteSettings`. This is independent of permanent deletion and affects career, editorial, gallery, home, performance, portfolio, professional, studio and writing tests.
  - Two failures were reproduced on a clean `HEAD` worktree and are therefore pre-existing: `test_ci_schema` finds `/api/v1/admin/profiles/{id}` in the public OpenAPI schema, and `test_studio` expects HTTP 409 but receives 400 for a profile slug conflict.
  - `test_ci_permissions` was already stale at `HEAD` (73 endpoints vs an expected 68); it is now updated to 74 because the gallery taxonomy DELETE endpoint is a new mutation.
- No browser/visual check of the new dialog or an end-to-end BFF delete was performed.
- Permanent deletion is irreversible. A database backup/restore policy should be confirmed before deleting real published content.
- Pending `PublicationInvalidationEvent` rows for permanently deleted content are not removed, and permanent delete does not currently enqueue an invalidation event. The public API reads current rows directly, but an external cache consumer could retain a deleted slug until its own TTL/refresh. If such a cache exists, define a `deleted` event contract before relying on immediate downstream invalidation.
- Profiles were deliberately left archive-only; this matches the agreed scope.

## Owner actions

1. Before deleting real published content, take a database backup and confirm the restore procedure.
2. Exercise the new flow in Studio on a harmless draft item: Archive first, then Delete permanently with the typed confirmation.
3. Run the full test suite in CI on disposable PostgreSQL after fixing the pre-existing `SiteSettings` test setup and the two baseline failures.
4. If a downstream cache or CDN relies on `PublicationInvalidationEvent`, decide whether permanent deletion should emit a dedicated `deleted` event.
