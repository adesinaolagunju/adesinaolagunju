# 70 — Identity publish-time visibility fix

**Status:** Completed with warnings (backend unit tests not run against a disposable PostgreSQL)
**Date:** 2026-12-02
**Scope:** Identity (biography) sections at `/admin/profiles/<id>/identity`. No deployment, no live provider calls, no `.env` changes, no secrets printed. A targeted data backfill was applied after explicit owner approval.

## Root cause

Identity sections were saved as `status=published`, `approved=True`, but with `publish_at=NULL`. The public managers use the publication gate:

```python
self.filter(status='published', approved=True, publish_at__lte=timezone.now())
```

`publish_at__lte=now` never matches `NULL`, so those sections were silently invisible. Confirmed for profile `1` (`ade123`): 4 published/approved/shareable `chapter` sections plus one `philosophy` section had no `publish_at`; the public API returned 7 sections and omitted those 5.

The identity editor also defaulted a new section's publish time to empty and offered no guard, unlike the profile/site-settings forms.

## Page mapping

- `chapter` (Biography chapter) → `/my-story`
- `acknowledgement` (Acknowledgement) → `/about`
- `value` / `philosophy` / `mission` → `/philosophy`
- `vision` / `mission` → `/vision`
- `milestone` → `/journey`
- `SiteProfile.bio` (edited on `/admin/profiles/<id>`, not `/identity`) → `/about` and `/profile`

## Files changed

- `backend/core/identity_views.py` — added `validate_publish_state()`; create and patch now reject published + approved without a publish time with a `publish_at` field error.
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx` — computes `publishMissing`, blocks save, shows the field error, adds a **Set publish time to now** shortcut (same pattern as profile/site settings), and warns on list rows that are published + approved without a publish time.
- `backend/tests/test_identity.py` — regression test for create and patch rejection plus the empty public response.

## Data remediation (approved)

After explicit owner approval, a transactional ORM backfill set `publish_at=now` on the five hidden profile-1 rows: 4 `chapter` sections and 1 `philosophy` section. Each row had its revision incremented and received a `ContentAudit` `published` event.

## Validation

- `backend && ./venv/bin/python -m py_compile core/identity_views.py tests/test_identity.py` — pass.
- `backend && DJANGO_SETTINGS_MODULE=config.test_settings POSTGRES_TEST_URL=…placeholder… manage.py check` — pass.
- `backend && … manage.py makemigrations --check --dry-run` — no changes detected.
- `frontend && npx tsc --noEmit --incremental false` — pass.
- `frontend && npx eslint 'app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx'` — pass.
- Public API `GET /api/v1/public/identity/ade123` — now returns 12 sections, including all 4 chapters, on both the local and deployed API.
- `GET http://localhost:3005/my-story` — HTTP 200 and the rendered HTML contains the chapter titles.
- Backend unit tests were **not** run: a disposable loopback PostgreSQL credential was unavailable, and tests must not target production.

## Not done

- No browser/visual verification beyond fetching the rendered `/my-story` HTML.
- The new regression test in `backend/tests/test_identity.py` still needs a CI run on disposable PostgreSQL.
