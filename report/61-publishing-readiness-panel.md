# 61 — Publishing Readiness Panel

**Status:** Completed (local dev only)  
**Date:** 2026-12-02  
**Scope:** Profile detail publishing readiness checklist, read-only admin readiness endpoint, slug-mismatch warning. No deployment, no production data changes, no live provider calls, no `backend/db.sqlite3`/`.env` changes, no secrets printed.

## Files changed

- `backend/core/content_views.py` — added `ProfileReadinessView` (GET) returning a boolean readiness checklist for a profile; added required imports (`os`, `timezone`).
- `backend/core/urls.py` — registered `GET /api/v1/admin/profiles/<pk>/readiness`.
- `frontend/app/api/studio/[resource]/[id]/route.ts` — proxied Studio BFF `GET /api/studio/profiles/:id?view=readiness` to backend readiness endpoint.
- `frontend/components/admin/publishing-readiness-panel.tsx` — new “Publishing readiness” panel with green/red checklist, plain-English fixes, and counts/match label.
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx` — mounted readiness panel; loads readiness state; shows warning banner when current profile slug matches configured site slug and the edited slug no longer matches.
- `backend/tests/test_content.py` — added readiness endpoint tests for auth protection/failure state and ready state.

## Behaviour changed

- **New admin endpoint:** `GET /api/v1/admin/profiles/<pk>/readiness` (active superuser required via `ProtectedView`/internal auth boundary). Returns `Cache-Control: private, no-store`.
- **Checklist items returned:**
  - Profile published, approved, and publish time set/due.
  - Site settings exist and are published, approved, and due.
  - Profile slug matches frontend `SITE_PROFILE_SLUG` — exposed only as `matches_site_profile_slug` boolean; env value is never returned.
  - At least one public identity section exists (`public_identity_count` included).
  - Portrait is set and is a public, ready image.
  - Public social links: `social_links_total` and `social_links_public` included.
- **Profile detail UI:** shows “Publishing readiness” panel with green/red status and plain-English fix for each failing item. Includes Refresh action.
- **Slug mismatch warning:** if readiness indicates current profile slug matches configured `SITE_PROFILE_SLUG`, editing slug to a different value shows a warning banner before save explaining public pages may be hidden until frontend env is updated/redeployed.

## Security/pattern notes

- Django remains security boundary: new endpoint is behind `ProtectedView` (active superuser + internal auth). It is read-only, so no `expected_revision`/409 stale-edit path applies.
- Reused existing patterns: `ProtectedView`, BFF Studio proxy route, `studioRequest`, `SiteProfile.public`/`SiteSettings`/`IdentitySection.public`/`SocialLink.public`/`MediaUsage` model checks, existing content test style.
- No env secret values exposed; only boolean match for `SITE_PROFILE_SLUG`.

## Validation

- `cd backend && ./venv/bin/python manage.py test tests.test_content -v 2 --keepdb` — **14 tests OK** (includes 2 new readiness tests).
- `cd frontend && npm run -s lint` — pass.
- `cd frontend && npm run -s typecheck` — pass.

## Not done / notes

- Did not add a separate frontend automated test for the profile detail panel; backend endpoint coverage and frontend lint/typecheck were run.
- Did not change BFF allowlist resource maps because readiness is implemented as a `view=readiness` GET on the existing allowed `profiles/:id` Studio route.
- Existing unrelated local workspace changes/untracked files were left untouched.
- The readiness endpoint reports current server-side/publication state; it does not mutate data and does not create audit records.