# Media details editing (admin)

## Completed
- Added `MediaAsset.revision` (default 1) and migration `backend/core/migrations/0027_media_asset_revision.py` for expected-revision concurrency.
- Added superuser-only `PATCH /api/v1/admin/media/<pk>` via `MediaDetailView.patch` and `update_media_details` service. Requires `expected_revision`; updates only `alt`, `caption`, `credit`, `focal_x`, `focal_y`; increments revision. Returns 409 on stale revision.
- Visibility changes are explicitly rejected by the PATCH serializer when `visibility` is present: "Visibility cannot be changed here. Use a separate confirmed action." Edit UI includes warning that private->public must remain a separate explicit confirmed action because the file becomes world-readable.
- Media serializer now includes `revision`, `usage_count`, and `references` (up to 20, `content_type/object_id/role/label`). Admin media dialog shows "N references" and reference labels; `core.siteprofile` references link to `/admin/profiles/<id>`.
- Media list API now supports `page`/`page_size` (default 24, max 100) and returns `count/page/page_size/has_more`; removed fixed 100-item cap. Frontend BFF forwards pagination; media dialog has "Load more".
- Frontend media dialog adds "Edit details" panel/form for alt/caption/credit/focal point, uses PATCH with `expected_revision`, and refreshes item state on save.

## Verification
- Backend: `cd backend && ../backend/venv/bin/python manage.py test tests.test_media --keepdb -v 1` — **OK, 9 tests** (includes PATCH revision/conflict and visibility-change rejection).
- Frontend: `npm run -s lint` — pass; `npm run -s typecheck` — pass.
- Prior targeted backend: `tests.test_social_contact tests.test_content tests.test_identity` — 29 OK.

## Warnings / limits
- Migration `0027_media_asset_revision.py` created but not applied to the real dev DB.
- Reference links are currently mapped only for `core.siteprofile`; other content types show labels but no deep link. `usage_count` is total; reference list capped at 20.
- No commit/push performed. No `backend/db.sqlite3` or `.env` changes.
