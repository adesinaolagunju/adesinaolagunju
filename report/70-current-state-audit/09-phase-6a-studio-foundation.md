# Phase 6a: Studio foundation

Date: 2026-12-06. Branch: `restructure/phase-6a-studio-foundation` (from `restructure/phase-5b-about-experience-services`). Not pushed, not deployed.

## Studio map and redirects

Sidebar, in order: Dashboard · CONTENT: Profile, Experience, Work, Insights, Gallery, Initiatives, Services · Inbox (unread badge) · Media · Settings (tabs: Security, Site stats, Privacy).

Permanent (308) redirects in `frontend/next.config.ts`, tested in `tests/e2e/specs/studio-foundation.spec.ts` (all 14 pass):

| From | To |
| --- | --- |
| `/admin/profiles` | `/admin/profile` |
| `/admin/profiles/:id` | `/admin/profile` |
| `/admin/profiles/:id/identity` | `/admin/profile#story` |
| `/admin/profiles/:id/career` | `/admin/experience` |
| `/admin/profiles/:id/portfolio` | `/admin/work` |
| `/admin/profiles/:id/social-links` | `/admin/profile#social` |
| `/admin/writing` | `/admin/insights` |
| `/admin/writing/new` | `/admin/insights/new` |
| `/admin/writing/:id` | `/admin/insights/:id` |
| `/admin/professional` | `/admin/initiatives` |
| `/admin/editorial` | `/admin/services` |
| `/admin/analytics` | `/admin/settings?tab=stats` |
| `/admin/privacy` | `/admin/settings?tab=privacy` |
| `/admin/security` | `/admin/settings?tab=security` |

The sidebar media library is gone: `MediaLibrary` opens only from `ImageField` (a dialog) and the library lives on `/admin/media`.

## Shared Studio components (`frontend/components/admin/ui/`)

| Component | File |
| --- | --- |
| ConfirmProvider, useConfirm (replaces every window.confirm) | `ui/confirm.tsx` |
| closeDialog helper (jsdom-safe) | `ui/dialog-utils.ts` |
| ConflictDialog (409: Reload latest, Copy my changes) | `ui/conflict-dialog.tsx` |
| TextField, TextArea, Select, Toggle, DateWithPrecision | `ui/fields.tsx` |
| SlugField (follows title until edited; sits in MoreOptions) | `ui/slug.tsx` |
| MoreOptions | `ui/more-options.tsx` |
| ImageField (media picker dialog, thumbnail, alt text) | `ui/image-field.tsx` |
| EditorShell, useUnsavedGuard (status, sticky actions, schedule, View on site, unsaved warning) | `ui/editor-shell.tsx` |
| ListView (search, status filter, sort, paging, bulk actions, empty state) | `ui/list-view.tsx` |
| slugify | `frontend/lib/slug.ts` |
| StatusChip (existing, reused) | `components/admin/status-chip.tsx` |
| Dashboard | `components/admin/dashboard.tsx` |
| Profile (single-profile guard, Basics, identity sections, social links) | `components/admin/profile-page.tsx` |
| Media | `components/admin/media-page.tsx` |
| Settings tabs | `components/admin/settings-page.tsx` |
| SingleProfile resolver for profile-scoped editors | `components/admin/single-profile.tsx` |
| Experience and Work screens | `components/admin/profile-scoped.tsx` |

## Backend

- Validation envelope (`backend/core/errors.py`): every `/api/v1/admin/` validation failure keeps the top-level `code` and `fields` and adds the nested object. Example (services create with a missing name and an unsafe URL):

```json
{"code": "validation_error", "fields": {"name": ["This field is required."], "public_url": ["Enter a valid value."]},
 "error": {"code": "validation", "message": "Please correct the highlighted fields.",
           "fields": {"name": ["This field is required."], "public_url": ["Enter a valid value."]}},
 "request_id": "…", "timestamp": "…"}
```

  Model validation (`full_clean`) now keeps field names (`message_dict`) in six persist sites. Messages never echo submitted values (tested).
- Attention (`GET /api/v1/admin/attention`, `backend/core/attention_views.py`; excluded from the public schema). Reasons: `site_offline`, `scheduled`, `private_media_in_use`, `missing_excerpt`, `missing_meta_description`, `missing_cover`, `hidden_credential_link`, `contact_delivery_failed`. Example (the fixture after seeding, with the article still uncovered):

```json
{"items": [
  {"kind": "article", "id": 1, "title": "Fixture article", "reason_code": "missing_cover",
   "reason_text": "Add a cover image. It is used for social and search previews.", "fix_url": "/admin/insights/1"},
  {"kind": "article", "id": 1, "title": "Fixture article", "reason_code": "missing_meta_description",
   "reason_text": "Add a meta description. It shapes the search result text.", "fix_url": "/admin/insights/1"}
 ],
 "counts": {"site_offline": 0, "scheduled": 0, "private_media_in_use": 0, "missing_excerpt": 0,
            "missing_meta_description": 1, "missing_cover": 1, "hidden_credential_link": 0, "contact_delivery_failed": 0}}
```

  Contact notifications are described as "Message from a visitor" (no name or subject). Queries are bounded (one count and one bounded fetch per reason; the test checks the query count does not grow with items).
- Pillar kind: `IdentitySection.Kind.PILLAR` (migration `0036_identity_pillar_kind`).
- Single profile: the existing guard (`create` refuses a second profile) is covered by a test.

## Screens

Screenshots (`report/70-current-state-audit/assets/phase-6a/`, taken by `tests/e2e/specs/capture-6a-screenshots.spec.ts` with `CAPTURE_6A=1`):

- `01-dashboard.png`
- `02-profile.png`
- `03-media.png`
- `04-needs-attention-empty.png` (fixture article given cover and meta description: "All good — everything published is visible.")

## Test counts

| Suite | Phase 5b end | Phase 6a end |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 189 | 205 OK |
| Unit (vitest) | 55 | 70 pass (14 shared components, 1 no-window-confirm guard) |
| E2E (Playwright, production build, fresh fixture) | 62 | 81 pass |

`manage.py check` clean; `makemigrations --check` no changes; `0036` migrated and reverted/reapplied on the disposable DB. `npm run gen:api:check` passes (regenerated for the pillar kind). `npm run lint` 0 warnings; `tsc --noEmit` clean. `grep -rn "window.confirm" frontend/components frontend/app` returns nothing.

## Commits

Backend: `fc78d6b`, `a7b229c`, `58fcd3f`, `a0211ea`, `b319e93`.
Frontend: `29b8403` (UI components), `cc5dac3` (shell, routes, redirects), `7c434aa` (dashboard), `f8bea55` (profile), `7b68ac9` (media, settings, confirm sweep), `cac6e99` (pillars, types), `5a3d698` (tests), `ffabae9` and `74d762b` (fixes), and the screenshot commit.

## Unsure items and deviations

1. **Not every item is rebuilt yet.** The shared components exist and are tested, but only the new pages use them. The Profile and Media pages use the field components; Dashboard uses its own list. The existing Experience, Work, Insights, Initiatives, Services, Gallery and Inbox editors keep their old markup (except the confirm replacements). Their ad-hoc classes were not removed, and EditorShell, ListView and ConflictDialog are not yet wired into them. The spec asks for these in 6b, but the phase rules say 6a must use them, so this is a gap.
2. **Profile saves.** Basics, identity sections and social links each save on their own; sections show a toast. Social links show a toast on add only. Contact and display reuses the existing `SiteSettingsPanel` unchanged, so I did not verify that it hides the site status and publish time, or that it has the résumé PDF toggle; the spec asks for both.
3. **Dashboard "Recently edited"** reads the audit endpoint with defensive field names. The fixture returns an empty list, so the real row shape is unverified.
4. **Media upload** applies one alt text, caption, credit and visibility to every file in a batch.
5. **Attention "scheduled" and "private_media_in_use"** are covered by backend tests but not by an e2e spec, and the dashboard fixture computes only the article reasons.
6. **Old route folders** `analytics`, `privacy` and `security` moved into components (`analytics-panel.tsx`, `privacy-panel.tsx`); their breadcrumbs still show inside Settings.
7. **Build.** I ran the backend-up build only (`next build` with the fixture up, guard passed). The backend-down build was not repeated for this phase.
8. **Keyboard and focus.** Dialogs use the native `<dialog>` element (focus trapped, Escape closes, focus returns). I did not run an automated accessibility audit.

## Verification commands

- Backend: `python manage.py test tests` (205 OK); `check`; `makemigrations --check`; migrate to 0035 and forward to 0036.
- Frontend: `npm run gen:api:check`; `npm run lint`; `npx tsc --noEmit`; `npx vitest run` (70 pass); `npm run build` with the fixture up (guard passed); `npx playwright test` (81 pass on the fresh fixture).
