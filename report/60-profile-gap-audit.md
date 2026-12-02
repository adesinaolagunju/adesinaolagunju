# 60 — Profile Area Gap Audit (Read-Only)

**Status:** COMPLETED (read-only audit, no files changed)  
**Date:** 2026-12-02  
**Scope:** `/admin/profiles`, profile detail, site settings, identity, media dialog, `/admin/preview/[id]`, and public profile/about/contact pages. No production data, DB, `.env`, or code was changed.

## Ranking method

Ranked by **how often an owner would hit the gap in normal profile setup/publishing**:

| Rank | Frequency | Meaning |
|---:|---|---|
| 1 | Very high | Hit on most first-time setups or routine publishes. |
| 2 | High | Hit frequently during normal content entry or troubleshooting. |
| 3 | Medium | Hit during specific but common editing tasks. |
| 4 | Low-medium | Hit occasionally, mostly during polish/review. |
| 5 | Low | Hit in edge cases or advanced review. |

## Ranked gap list

### 1. Public contact/location fields expected by owner/public pages are not editable in Studio (Very high)

**What’s missing**
- **Public contact email / WhatsApp / profile location** have no Studio fields. Public contact pulls email/WhatsApp from env vars, not profile content: `frontend/app/(public)/contact/page.tsx:10-13,18-22`.
- **Social link records are not editable in Studio profile area.** Backend has `SocialLink` model/service/public serialization (`backend/core/models.py:279-285`, `backend/core/content_services.py:85,88-120`, `backend/core/serializers.py:23-29,49-56,82-92`, `backend/core/content_views.py:123-139`), but there is no admin social-link endpoint in API URLs (`backend/core/urls.py` has no `social-link` route) and no Studio allowlist/resource/UI for social links (`frontend/lib/studio-allowlist.ts`, `frontend/components/admin/site-settings-panel.tsx:10-62` only exposes `show_social_links` toggle).
- **Public profile has no location field.** `SiteProfile` only has `display_name`, `headline`, `bio`, slug/publication fields (`backend/core/models.py:260-266`, `backend/core/serializers.py:35-45,67-75`, `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx:92-105`). Location exists in other domains (career/gallery/professional), not profile identity.

**Owner impact**
- Owners expect “Contact details” and “Social links” to be editable where they edit profile/site settings. Instead they can only toggle “Show public social links” (`frontend/components/admin/site-settings-panel.tsx:55`) with no way to manage the links.
- Public contact can show env-configured email/WhatsApp, but owners cannot change them in Studio; missing env values produce “No additional public contact details are available.” (`frontend/app/(public)/contact/page.tsx:22`).

**Exact paths**
- `frontend/app/(public)/contact/page.tsx`
- `frontend/lib/public-site.ts`
- `frontend/components/admin/site-settings-panel.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
- `backend/core/models.py`
- `backend/core/serializers.py`
- `backend/core/content_services.py`
- `backend/core/content_views.py`
- `backend/core/urls.py`
- `frontend/lib/studio-allowlist.ts`

### 2. Generic 400/validation errors hide which field failed (High)

**Where it happens**
- **Studio BFF normalizes all 400s to one message:** `Please check the submitted fields.` (`frontend/lib/studio-proxy.ts:34-41`).
- **Backend commonly collapses validation into generic messages:**
  - Profile/identity/settings: `Invalid content.`, `Invalid identity content or date.`, `Invalid site settings.` (`backend/core/content_views.py:203,229`; `backend/core/identity_views.py:50-55,272-276`).
  - Media upload maps Django validation to `Invalid image or metadata.` (`backend/core/media_views.py:79-82`); service raises specific validation reasons internally but API flattens them (`backend/core/media_services.py:57-126`).
  - Portfolio/career services often raise `ValidationError(exc.messages[0])` / generic invalid-content (`backend/core/career_services.py:21-24,320-327`; `backend/core/portfolio_services.py:21-25`).
- **Frontend editors mostly surface `reason.message` from BFF**, so field-level detail is lost: profile (`frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx:64-69`), identity (`frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx:76-80`), career (`frontend/components/admin/career-editor.tsx:237-243`), portfolio (`frontend/components/admin/portfolio-editor.tsx:210-217`), site settings (`frontend/components/admin/site-settings-panel.tsx:47`), media (`frontend/components/admin/media-library.tsx:83-89,106-119`).

**Owner impact**
- Frequent during saves with slug/date/media/nested-row errors. Owner sees “check submitted fields” but not which field, especially painful in portfolio nested forms and media metadata.

**Exact paths**
- `frontend/lib/studio-proxy.ts`
- `backend/core/content_views.py`
- `backend/core/identity_views.py`
- `backend/core/media_views.py`
- `backend/core/media_services.py`
- `backend/core/career_services.py`
- `backend/core/career_views.py`
- `backend/core/portfolio_services.py`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx`
- `frontend/components/admin/career-editor.tsx`
- `frontend/components/admin/portfolio-editor.tsx`
- `frontend/components/admin/site-settings-panel.tsx`
- `frontend/components/admin/media-library.tsx`

### 3. UI allows states that backend/public logic effectively hides (High)

**Cases**
- **Published + approved + blank publish time is saveable in identity/career/portfolio forms.** Profile and site settings block it client-side (`frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx:35,49-53,100`; `frontend/components/admin/site-settings-panel.tsx:21,35-38,57-59`), but identity has no equivalent guard (`frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx:121-127`) and career/portfolio forms expose publish time without that guard (`frontend/components/admin/career-editor.tsx:344-351`; `frontend/components/admin/portfolio-editor.tsx` publication fields). Backend visibility requires due publish time (`backend/core/models.py:152-171,176-181`), so content stays hidden.
- **Public/approved profile with no public site settings becomes effectively invisible on public identity/site surfaces.** Public site identity and identity require public `SiteSettings` (`backend/core/content_views.py:106-140`; `backend/core/identity_views.py:67-71`). Public pages return “not available”/empty states when identity/site cannot resolve (`frontend/components/public/identity-page.tsx:34-42`; `frontend/lib/public-identity.ts:14-40`; `frontend/lib/public-site.ts:36-66`).
- **Profile form can be saved as published/approved with blank publish time before client guard?** Client blocks submit, but backend/public rule still hides null publish time (`backend/core/models.py:152-171`); the mismatch is UX-risky and inconsistent across editors.

**Owner impact**
- Very common “I clicked publish/approved but it’s not live” confusion. Also common after publishing profile before site settings exist/are public.

**Exact paths**
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
- `frontend/components/admin/site-settings-panel.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx`
- `frontend/components/admin/career-editor.tsx`
- `frontend/components/admin/portfolio-editor.tsx`
- `backend/core/models.py`
- `backend/core/content_views.py`
- `backend/core/identity_views.py`
- `frontend/lib/public-site.ts`
- `frontend/lib/public-identity.ts`
- `frontend/components/public/identity-page.tsx`

### 4. Media metadata cannot be edited after upload (Medium)

**What’s missing**
- Upload accepts `alt`, `caption`, `credit`, `visibility`, `focal_x`, `focal_y` only at creation (`backend/core/media_views.py:29-37,67-86`; `backend/core/media_services.py:88-126`).
- Media admin API exposes only `GET/POST` list and `DELETE` detail; no PATCH/update (`backend/core/media_views.py:52-101`, `backend/core/urls.py:94-95`).
- Media dialog has upload form and delete/select, but no edit action for existing asset metadata (`frontend/components/admin/media-library.tsx:36-170`).
- Frontend media BFF only proxies GET/POST/DELETE (`frontend/app/api/media/route.ts`, `frontend/app/api/media/[id]/route.ts`).

**Owner impact**
- Common after upload: typo in alt/caption/credit, wrong focal point, or needs visibility change. Current workaround is delete/reupload, but delete is blocked when asset is referenced (`backend/core/media_services.py:129-147`, `frontend/components/admin/media-library.tsx:111-124,164-166`).

**Exact paths**
- `frontend/components/admin/media-library.tsx`
- `frontend/app/api/media/route.ts`
- `frontend/app/api/media/[id]/route.ts`
- `backend/core/media_views.py`
- `backend/core/media_services.py`
- `backend/core/models.py` (`MediaAsset`, `MediaUsage`)
- `backend/core/urls.py`

### 5. Identity ordering controls missing for non-chapter kinds (Medium)

**What’s missing**
- UI only shows Move up/down for chapters and calls reorder endpoint for chapters (`frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx:92-105,109`).
- Reorder API accepts only `chapters` and filters `kind='chapter'` (`backend/core/identity_views.py:158-191`).
- Non-chapter kinds have `position` in model/admin serializer (`backend/core/models.py:341-367`; `backend/core/identity_views.py:28-34`) and form state defaults `position:0` (`frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx:27`), but no position input/control in identity form.
- Public ordering: non-milestones ordered by `position,id`; milestones ordered by date then `position,id` (`backend/core/identity_views.py:72-77`). Owners cannot intentionally order acknowledgements/values/mission/vision/philosophy entries.

**Owner impact**
- Hits when owners add more than one item in those kinds; order becomes creation/id-dependent and not adjustable in Studio.

**Exact paths**
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx`
- `backend/core/identity_views.py`
- `backend/core/models.py`

### 6. `/admin/preview/[id]` has a hard 5s timeout and renders only a summary (Low-medium)

**What it does**
- Server component fetches admin profile detail directly with `AbortSignal.timeout(5000)` and `cache: no-store` (`frontend/app/(admin)/admin/preview/[id]/page.tsx:16-26`).
- On timeout/fetch failure: “Preview is temporarily unavailable.”; on non-ok: “Preview is unavailable or your session has expired.” (`frontend/app/(admin)/admin/preview/[id]/page.tsx:23-26`).

**What it does not render**
- Only display name, status chip, headline, bio, revision, approved/not approved (`frontend/app/(admin)/admin/preview/[id]/page.tsx:27-35`).
- No portrait, no site settings state, no identity sections, no career/portfolio content, no public layout/nav, no contact/social-link rendering, no media usage context. It is not a public-page preview.

**Owner impact**
- Lower frequency, but confusing during review: owners may expect full-page preview; slow/cold backend causes false-negative “unavailable”.

**Exact paths**
- `frontend/app/(admin)/admin/preview/[id]/page.tsx`
- `backend/core/content_views.py` (`ProfileAdminView` serves the data)
- `backend/core/serializers.py` (`ProfilePreviewSerializer`)

## Audit notes / confidence

- Evidence is source-based (read-only). I did not run live UI flows or mutate data.
- The audit intentionally focused on the requested profile/admin/public surfaces; related domains (gallery/career/professional) were only used as context where they expose similar missing fields. 
- Existing local workspace changes/untracked report files were left untouched; this report is a new file only.