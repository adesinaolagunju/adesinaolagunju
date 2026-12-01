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

## Deployed verification

The live deployment was then checked directly:

| URL | Result |
| --- | --- |
| `https://adesinaolagunju.onrender.com/api/v1/health/ready` | `200` |
| `https://adesinaolagunju.onrender.com/api/v1/public/homepage` | `200` with name, headline, bio, portrait |
| `https://adesinaolagunju.onrender.com/api/v1/public/gallery` | `200` with the `wole` entry |
| `https://adesinaolagunju.vercel.app/` | Renders “Adesina / Software Engineer / biography” |
| `https://adesinaolagunju.vercel.app/gallery` | Renders the published photograph |

So the Render backend and the Vercel frontend share the corrected database. A stale browser tab was showing the old fallback; a fresh load shows content.

## Local development: why `http://localhost:3000` stayed empty

After the data fix the deployed site rendered, but the local frontend still showed the fallback. The cause was latency, not data:

- The local Django server talks to Supabase in `eu-west-1`. Measured from this machine: first DNS lookup ~10s, TCP connect 0.2–1s, a fresh database connection 2–20s, and individual queries 0.2–2.7s.
- The homepage issues many sequential queries, so `/api/v1/public/homepage` took **~26s cold and ~12s warm** on the local backend.
- Every public frontend fetcher had a hard-coded `AbortSignal.timeout(3000)`. The 3-second abort fired, `getHomepage()` returned `null`, and the page showed “Published information is not available right now.”

Production was unaffected because Render can reach Supabase quickly.

### Local fix

- `frontend/lib/upstream-timeout.ts` (new, server-only):
  - `PUBLIC_UPSTREAM_TIMEOUT_MS` — configurable public fetch timeout, default **3000ms**, clamped to 1,000–120,000ms.
  - `PUBLIC_BACKEND_URL` — optional origin for public, read-only requests only; defaults to `BACKEND_URL`, so admin/BFF traffic is unchanged.
- Replaced the hard-coded public timeouts/base URLs across the public fetchers (`public-home`, `public-site`, `public-gallery`, `public-articles`, `public-identity`, `public-career`, `public-portfolio`, `public-writing`, `public-professional`, `public-editorial`, `public-privacy`, `seo`, `discovery`, `public-search`, `media-proxy`, and the site-settings/resume route handlers).
- `backend/config/settings.py` now accepts `DATABASE_CONN_MAX_AGE` (default `0`, unchanged for production). Local `backend/.env` sets `600`; use `manage.py runserver --nothreading` to reuse the connection.
- Local `frontend/.env.local` (ignored) now sets:
  - `SITE_PROFILE_SLUG=ade123`
  - `PUBLIC_BACKEND_URL=https://adesinaolagunju.onrender.com`
  - `PUBLIC_UPSTREAM_TIMEOUT_MS=45000`

With those values the local public pages read from the fast deployed API while admin traffic still uses the local backend. Verified locally:

| Local URL | Result |
| --- | --- |
| `/` | Renders Adesina, headline, biography |
| `/about` | Renders biography |
| `/profile` | Renders identity |
| `/gallery` | Renders the published photograph |

Warm local loads are still ~6–12s because this machine’s route to the remote services is slow; that is a development-environment limitation, not the publication gate. Production uses the same code with the 3s default.

## Remaining deployment gap (separate from publication)

The live site still shows a minimal header/footer (`Home / Privacy / Sitemap`) and `/about` and `/profile` say “This information is not available right now.” That is not a data-publish problem:

- `getPublicSite()` in `frontend/lib/public-site.ts` reads `process.env.SITE_PROFILE_SLUG` and returns `null` when it is missing or malformed.
- A `null` site yields the minimal navigation, and `/about` and `/profile` fall back to the unavailable state.
- The backend endpoints are correct: `/api/v1/public/site-settings/ade123` and `/api/v1/public/structured-identity/ade123` both return `200`.

**Owner action:** in the Vercel project (Production environment) set `SITE_PROFILE_SLUG=ade123` and redeploy. Optionally also set `PUBLIC_CONTACT_EMAIL` / `PUBLIC_WHATSAPP_NUMBER`, which the contact page currently reports as unavailable.

## Not done

- No deploy, migration, credential, DNS/TLS or live email change.
- `SITE_PROFILE_SLUG` was not set on Vercel because no Vercel CLI/API credential is available in this workspace.
- The gallery entry was not marked featured, so it appears on `/gallery` but not in the homepage photo strip.

## Files changed

- `frontend/lib/dates.ts`
- `frontend/lib/upstream-timeout.ts` (new)
- `frontend/lib/public-home.ts`, `public-site.ts`, `public-gallery.ts`, `public-articles.ts`, `public-identity.ts`,
  `public-career.ts`, `public-portfolio.ts`, `public-writing.ts`, `public-professional.ts`, `public-editorial.ts`,
  `public-privacy.ts`, `seo.ts`, `discovery.ts`, `public-search.ts`, `media-proxy.ts`
- `frontend/app/api/site-settings/[slug]/route.ts`, `frontend/app/api/resume/[slug]/route.ts`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
- `frontend/components/admin/site-settings-panel.tsx`
- `frontend/.env.example`
- `backend/config/settings.py`
- `docs/publishing-workflow.md`, `docs/deployment-staging.md`
- `report/51-app-system-guide/10-troubleshooting-for-beginners.md`
- `report/53-homepage-empty-publish-time-diagnosis.md` (this report)

Ignored local configuration (not committed): `backend/.env` (`DATABASE_CONN_MAX_AGE=600`) and
`frontend/.env.local` (`SITE_PROFILE_SLUG`, `PUBLIC_BACKEND_URL`, `PUBLIC_UPSTREAM_TIMEOUT_MS`).
