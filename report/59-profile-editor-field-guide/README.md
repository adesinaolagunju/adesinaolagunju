# 59 — Profile editor field guide

**Status: COMPLETED (source-level study)**

This report documents every screen, field, button and behaviour in the profile-editor area of Studio: `/admin/profiles`, `/admin/profiles/[id]`, `/admin/profiles/[id]/identity`, `/admin/profiles/[id]/career`, `/admin/profiles/[id]/portfolio`, and the related `/admin/preview/[id]` route. It also covers the media library that every editor opens, the publication rules shared by all of them, and the public effects of each field.

It was written by reading the frontend and backend source. It has been updated to match post-implementation changes (identity reorder/restore/slug autosuggest/body-required UI, career skill Group required, portfolio empty-nested-row drop/date month-day inputs/technology archive, media edit-details/pagination/references/revision). No production data was altered. No commit, push or deployment was performed for this report.

## Who this is for

- The site owner filling in a profile for the first time.
- Anyone operating Studio who needs to know why something is or is not visible publicly.
- A future developer who needs the exact field limits, API paths and validation rules without re-reading the whole codebase.

## The one rule to remember

A profile, site setting, identity section, career entry, project or technology is **public only when all of these are true**:

1. its own `status` is `published`;
2. its own `approved` is checked;
3. its own `publish_at` is set and is now or in the past;
4. its parent profile is also published, approved and due;
5. for site settings, identity, career, portfolio and social links, the site settings also exist, are published, approved and due;
6. for identity sections, `is_private` is unchecked;
7. for portfolio children and social links, the child’s own gate is also satisfied.

A blank `publish_at` never satisfies the gate. `status=published` plus `approved=true` plus an empty publish time is hidden, not published. Studio blocks that combination on the profile and site-settings forms, but the backend still treats it as hidden.

## Route map

| Route | What it is |
| --- | --- |
| `/admin` | Static administrator sign-in page. |
| `/admin/profiles` | Static profile list, search/filter and “New profile” dialog. |
| `/admin/profiles/[id]` | Profile detail: name, slug, headline, biography, status/approval/publish time, portrait, site settings. |
| `/admin/profiles/[id]/identity` | Biography chapters, acknowledgements, values, mission, vision, philosophy and timeline milestones. |
| `/admin/profiles/[id]/career` | Organizations, education, experience, skill groups, skills, credentials and credential import. |
| `/admin/profiles/[id]/portfolio` | Case studies (projects) and technologies. |
| `/admin/preview/[id]` | Admin-only, read-only profile summary preview. Not a full public-page preview. |

The `(studio)` folder is a Next.js route group, so it adds **no URL segment**. `/admin/profiles/1` is the real URL, not `/admin/studio/profiles/1`.

## Files in this report

| File | Contents |
| --- | --- |
| `01-routes-access-and-flows.md` | Access model, route-by-route behaviour, BFF/API plumbing, timeouts, error messages, unsaved-change guards. |
| `02-profile-and-site-settings.md` | Profile list fields, every profile-detail field, portrait, site settings, save flow, public effects. |
| `03-identity-editor.md` | Every identity field, section kinds, date rules, reorder rules, archive rules, public pages. |
| `04-career-editor.md` | Every career tab and field, date rules, media attachments, overlap warnings, credential import format. |
| `05-portfolio-editor.md` | Technologies, every project field, nested sections/metrics/links/media, preview, public portfolio. |
| `06-media-library.md` | Upload fields and limits, visibility, focal point, selection, deletion, security notes. |
| `07-publication-validation-and-api-reference.md` | Publication gate matrix, status/revision/slug/date semantics, API and BFF map, error reference. |
| `08-operator-checklist-and-troubleshooting.md` | Step-by-step fill-in checklist, launch checks, common failures and fixes. |

## Source of truth used

Frontend:

- `frontend/app/(admin)/admin/(studio)/profiles/page.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/career/page.tsx`
- `frontend/app/(admin)/admin/(studio)/profiles/[id]/portfolio/page.tsx`
- `frontend/app/(admin)/admin/preview/[id]/page.tsx`
- `frontend/components/admin/career-editor.tsx`
- `frontend/components/admin/portfolio-editor.tsx`
- `frontend/components/admin/site-settings-panel.tsx`
- `frontend/components/admin/media-library.tsx`
- `frontend/components/admin/studio-shell.tsx`
- `frontend/components/admin/crud.tsx`
- `frontend/lib/studio-allowlist.ts`, `studio-proxy.ts`, `studio-client.ts`, `dates.ts`, `media-proxy.ts`
- `frontend/app/api/studio/**`, `frontend/app/api/media/**`

Backend:

- `backend/core/models.py`
- `backend/core/serializers.py`
- `backend/core/content_views.py`, `content_services.py`
- `backend/core/identity_views.py`
- `backend/core/career_views.py`, `career_serializers.py`, `career_services.py`
- `backend/core/portfolio_views.py`, `portfolio_serializers.py`, `portfolio_services.py`
- `backend/core/media_views.py`, `media_services.py`
- `backend/core/urls.py`

## Verification note

The field constraints in this report were checked against both the UI attributes and the backend model/serializer validation. Where the UI and the backend differ, that difference is called out explicitly, because those differences are where most save failures and “published but invisible” surprises come from.

Serializer behaviour for two ambiguous cases was checked locally without writing data:

- A blank `organization` on education/experience/credential is treated as `null` by the backend, so the “use a plain-text name instead” option works.
- A blank `group` on a skill is rejected by the backend because a skill must belong to a group; the UI does not mark the field required, so the save returns a generic field error.

## Outstanding deployment items (not part of this report)

The live deployment still has separate, already-documented configuration gaps. See `report/56-post-redeploy-verification.md` for the `SITE_PROFILE_SLUG` issue and `report/58-health-database-keepalive.md` for the backend keepalive deployment note. Those are environment/deployment matters, not profile-editor field behaviour.


## Post-change updates (2026-05)

- Social/contact: Site settings include contact email, WhatsApp, location with independent “show publicly” switches (default off). Social links have a dedicated Manage social links page (CRUD/archive, no delete). Public exposure gated by profile/settings publication and show switches.

- Identity: slug auto-suggest from title (editable), Move up/Move down for every kind scoped by kind, Restore for archived sections, public-page label and published-but-private warning, Body required in UI for non-milestone kinds.
- Career: Skill Group marked required in UI.
- Portfolio: completely empty nested rows dropped on save; start/end month/day inputs shown for finer precision; technology Archive button added.
- Media: Edit details (alt/caption/credit/focal, revision conflict), references/count, paginated list with Load more; visibility cannot change via metadata edit.
