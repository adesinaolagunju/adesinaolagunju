# 62 — Profile & Site Settings Form Improvements

**Status:** Completed (local dev only)  
**Date:** 2026-12-02  
**Scope:** Profile detail/site settings form improvements. No deployment, no production data changes, no live provider calls, no `backend/db.sqlite3`/`.env` changes, no secrets printed.

## Files changed

- `backend/core/content_services.py` — auto-create draft `SiteSettings` on profile creation; added `publish_profile_and_settings()` transactional action.
- `backend/core/content_views.py` — added `ProfilePublishTogetherView`, `PublishTogetherSerializer`, shared `settings_data()` helper; wired imports/transaction.
- `backend/core/urls.py` — registered `POST /api/v1/admin/profiles/<pk>/publish-together`.
- `frontend/app/api/studio/[resource]/[id]/route.ts` — proxied Studio BFF operation `publish-together` to backend endpoint.
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx` — added “Publish profile and settings together” action with confirmation dialog; clearer “Set publish time to now” copy; character counters for display name/slug/headline; settings state wiring.
- `frontend/components/admin/site-settings-panel.tsx` — exported `Settings` type and `onSettings` callback; clearer “Set publish time to now” copy.
- `backend/tests/test_content.py` — updated tests for auto-created settings behavior; added tests for auto-create settings, publish-together auth/update, and stale-revision 409.

## Behaviour changed

- **Publish profile and settings together:** New admin action sets profile and site settings to `status=published`, `approved=true`, `publish_at=now` in one transaction. Confirmation dialog lists what becomes public. Existing separate profile/site-settings controls remain.
- **Auto-create site settings:** `create_profile()` now creates a draft `SiteSettings` record (if missing) so new profiles do not hit “settings do not exist yet”. Existing profiles are unaffected by migrationless runtime code; publish-together also creates settings if missing.
- **Publish now clarity:** “Publish now” renamed to “Set publish time to now”; helper text clarifies it only fills local time and user must still save.
- **Character counters:** Profile form shows `x/150` for display name, `x/120` for slug, `x/250` for headline.

## Security/pattern notes

- Django remains security boundary: new publish-together endpoint uses `ProtectedView` (active superuser/internal auth) and enforces `expected_profile_revision` + `expected_settings_revision` with 409 on stale/conflict via `RevisionConflict`/`Conflict`.
- Reused existing patterns: `content_services` transaction/revision/audit model, BFF Studio operation mapping, `studioRequest`, existing settings/profile serializers/data shapes.
- No env/secret values exposed; no DB/.env touched.

## Validation

- `cd backend && ./venv/bin/python manage.py test tests.test_content -v 2 --keepdb` — **17 tests OK** (includes 3 new tests; 6 existing tests updated for auto-created settings).
- `cd frontend && npm run -s lint` — pass.
- `cd frontend && npm run -s typecheck` — pass.

## Not done / notes

- Did not add frontend component tests; covered by backend tests + frontend lint/typecheck.
- Did not backfill draft `SiteSettings` rows for pre-existing profiles in a migration; `create_profile` covers new profiles and publish-together handles missing settings at publish time. Existing profile detail/settings panel still loads existing settings.
- Existing unrelated local workspace changes/untracked files were left untouched.