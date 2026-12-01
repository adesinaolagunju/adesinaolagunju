# 53 — Homepage empty: missing publish time diagnosis

**Gate: RESOLVED for the configured database; guard added.**

This report records a read-only inspection of the configured PostgreSQL database, the exact reason every public route returned `404`, a small Studio guard that prevents the same mistake, and the two-field correction the owner authorized and that was then applied. No account, credential, schema, migration, deployment, DNS/TLS or live-email change was made. No secret value appears in this report.

## Symptom

The Studio showed the profile and a gallery entry as published, but the public site showed only:

> Welcome — Published information is not available right now.

Direct checks of the public API all returned `404`:

| Route | Status |
| --- | --- |
| `/api/v1/public/homepage` | `404` |
| `/api/v1/public/gallery` | `404` |
| `/api/v1/public/profile` | `404` |
| `/api/v1/public/articles` | `404` |

## What the database actually contained

The database was reachable again from this shell (the earlier pooler DNS failure had cleared). Read-only queries returned:

**`SiteProfile` (1 row)**

| Field | Value |
| --- | --- |
| `status` | `published` |
| `approved` | `True` |
| `publish_at` | **`NULL`** |
| `revision` | `3` |

**`SiteSettings` (1 row, same profile)**

| Field | Value |
| --- | --- |
| `status` | `published` |
| `approved` | **`False`** |
| `publish_at` | **`NULL`** |

**`GalleryEntry` (1 row, same profile)**

| Field | Value |
| --- | --- |
| `status` | `published` |
| `approved` | `True` |
| `publish_at` | `2026-12-01 05:28:44+00:00` |
| `consent` | `True` |
| asset visibility / upload / type | `public` / `ready` / `image` |
| `featured` | `False` |

## Root cause

Public visibility is a single gate, and it requires **status, approval and a due publish time** together:

```python
class PublicQuerySet(models.QuerySet):
    def visible(self):
        return self.filter(status='published', approved=True, publish_at__lte=timezone.now())
```

`ChildPublishedManager` then requires the **parent profile** to pass that same gate before any child content (site settings, gallery, articles, identity, portfolio, and so on) can be public.

The profile was `published` and `approved`, but `publish_at` was `NULL`. `publish_at__lte=now` never matches `NULL`, so:

- `SiteProfile.public.first()` returned nothing.
- `PublicHomepageView` and the gallery/profile views raise `Http404` when the profile is not visible.
- The gallery entry looked published because it had its own publish time, but its parent profile gate still hid it.

The two views that fail first:

```python
# backend/core/home_views.py — PublicHomepageView
profile = SiteProfile.public.first()
if not profile or not SiteSettings.public.filter(profile=profile).exists():
    raise Http404
```

```python
# backend/core/gallery_views.py
def public_profile():
    profile = SiteProfile.public.first()
    if not profile or not SiteSettings.public.filter(profile=profile).exists():
        raise Http404
```

A second, independent blocker was also present: `SiteSettings` was `approved=False` with `publish_at=NULL`, so even after the profile became visible the homepage would still `404`.

This is not a code defect in the publication gate; it is the documented contract. The usability defect is that the profile and settings forms let the owner save `published + approved` with an empty publish time. The gallery **batch publish** button correctly sets `publish_at=timezone.now()`, which is why the gallery entry had a date and the profile did not.

## Owner fix (two fields)

The equivalent Studio steps are:

1. **Profile** → set **Publish at (your local time)** to now (or a past date/time) → keep **Status: Published** and **Approved for publication** checked → **Save changes**.
2. **Public site settings** panel on the same page → check **Approved for publication**, set **Publish at** to now/past, keep **Status: Published** → **Save site settings**.

The owner authorized applying this correction, so it was done through the service layer (`update_profile` / `update_related`), which preserved revisions and wrote `ContentAudit` rows:

| Record | Before | After |
| --- | --- | --- |
| SiteProfile | `publish_at=NULL`, rev 3 | `publish_at` set to apply time, rev 4 |
| SiteSettings | `approved=False`, `publish_at=NULL`, rev 1 | `approved=True`, `publish_at` set to apply time, rev 2 |

After that, `/` renders the name, headline and biography, and `/gallery` lists the published entry. The homepage "photos" strip only shows entries with **featured** enabled, so the gallery photo appears on `/gallery` but not on `/` until it is marked featured.

Do not set a publish time in the future unless the intent is scheduled publication; a future time keeps the site hidden until it is due.

## Guard added

So this cannot be saved silently again:

- `frontend/lib/dates.ts` — added `nowLocalDateTime()`.
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
  - A published + approved profile with an empty publish time now shows a field error, disables **Save changes**, and explains why on submit.
  - A **Publish now** link fills the current local time.
- `frontend/components/admin/site-settings-panel.tsx`
  - The same validation and **Publish now** link for site settings.

Future scheduled times remain allowed; only the empty value is blocked.

## Evidence (local, read-only inspection)

| Check | Result |
| --- | --- |
| Database connection (`connection.ensure_connection()`) | OK |
| `SiteProfile.public` / `SiteSettings.public` counts (before) | `0` / `0` |
| Django test client public routes (before) | `404` for homepage, gallery, profile, articles |
| `npm run typecheck` | Pass |
| `npx eslint` on the three changed files | Pass |
| `npm run test:unit` | 6 files / 17 tests pass |
| `SiteProfile.public` / `SiteSettings.public` counts (after) | `1` / `1` |
| `/api/v1/public/homepage` | `200` (name “Adesina”) |
| `/api/v1/public/gallery` | `200` (1 entry: `wole`) |
| `/api/v1/public/articles` | `200` |
| `/api/v1/public/profiles/ade123`, `/site-settings/ade123`, `/identity/ade123`, `/structured-identity/ade123` | `200` |

Homepage `photos` was `0` because the gallery entry is not featured; this is expected and separate from the publication gate.

## Not done

- No deploy, migration, credential, DNS/TLS or live email change.
- The public site was verified through the Django test client against the configured database, not by loading the deployed public URL in a browser.
- The gallery entry was not marked featured, so it appears on `/gallery` but not in the homepage photo strip.

## Files changed

- `frontend/lib/dates.ts`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
- `frontend/components/admin/site-settings-panel.tsx`
- `docs/publishing-workflow.md`
- `report/51-app-system-guide/10-troubleshooting-for-beginners.md`
- `report/53-homepage-empty-publish-time-diagnosis.md` (this report)
