# Phase 6b: Studio editors (partial: Insights, Gallery, Media batch and Work done)

Date: 2026-12-07. Branch: `restructure/phase-6b-studio-editors` (from `restructure/phase-6a-studio-foundation`). Not pushed, not deployed.

## Status

| Item | Status |
| --- | --- |
| Insights editor, list, Topics and tags | done (batch 1) |
| Insights follow-ups: cover thumbnail and alt on load; Preview; + New topic | done |
| Gallery: Photos (drop zone, review grid, batch publish, existing grid, side panel) and Albums | done (no album cover: the backend stores none) |
| Media batch: each file its own alt text, shared review component | done |
| Work: list, editor, sections, metrics, links, images, Preview | done (see unsure items for fields the backend lacks) |
| Experience, Initiatives, Services, Inbox, Contact and display | not started |
| Dashboard "Recently edited" mapping, Settings breadcrumbs | not started |
| Clean-up: delete career, professional and editorial editors; remove remaining ad-hoc styles | not started |

Done in this batch: the Insights follow-ups, the shared review components, the Gallery, the Media batch and the Work editor.

## Effort table

| Task | Old (audit §6) | New (counted from the e2e path) |
| --- | --- | --- |
| Publish an article | ~10–12 | **4** — New article, title, body, Publish (`insights-editor.spec.ts`) |
| Publish 5 photos | ~14–18 | **8** — choose files (1), alt text for each of 5 photos (5), Publish all (1), confirm (1). Counted for 3 photos (6 actions: `gallery-editor.spec.ts`); the 5-photo figure adds one action per extra photo, so it is extrapolated, not run. |
| Add a job with a new organisation | not in audit | not measured (Experience not rebuilt) |
| Publish a case study | not in audit | **10** — New case study, title, Add section, its text, Add section, its text, new technology, Add technology, tick it, Publish (`work-editor.spec.ts`) |

## Per editor: main screen vs MoreOptions

- **Insights article.** Main: Title, Excerpt, Cover, Topic (with + New topic), Tags, Body, Publish at. MoreOptions: slug, SEO title, meta description (counter against 155), canonical URL, noindex, featured, private note, references. History and Archive are below the editor.
- **Gallery photo review (per photo).** Main: Alt text (required, with the accessibility hint), Caption, Date taken, Location, Album (or + New album). MoreOptions: Story. Batch: Publish all, Save all as drafts, and one soft people notice.
- **Gallery existing photo (side panel).** Main: Alt text, Caption, Date taken, Location, Album. MoreOptions: Story.
- **Media batch (per file).** Main: Alt text (required), Visibility. MoreOptions: Caption, Credit.
- **Work.** Main: Title, Summary, Your role, Start and End dates, Ongoing, Cover, Live URL, Repository URL, Technologies (inline create), sections (each optional), metrics, links, images. MoreOptions: slug, kind of work, featured and order, confidential, private note.

## Screenshots

`report/70-current-state-audit/assets/phase-6b/` (taken by `tests/e2e/specs/capture-6b-screenshots.spec.ts`, `CAPTURE_6B=1`):

- `insights-list.png`, `insights-editor.png`
- `gallery-review.png` (the review grid with the drop zone and the people notice)
- `media-review.png`
- `work-list.png`, `work-editor.png` (new case study)

Not captured yet: the Gallery photo grid and side panel, the Albums tab, and an existing case study's editor. The capture spec can add them.

## Deleted files

- Batch 1: `frontend/components/admin/writing-editor.tsx`, `frontend/components/admin/writing-list.tsx`
- Batch 2: `frontend/components/admin/gallery-editor.tsx`, `frontend/components/admin/portfolio-editor.tsx`, `frontend/tests/e2e/specs/gallery-upload.spec.ts` (replaced by `gallery-editor.spec.ts`, which covers the same behaviour with per-photo alt text)

Still in use (rebuilt in the next batch, then deleted): `career-editor.tsx` (Experience), `professional-editor.tsx` (Initiatives), `editorial-editor.tsx` (Services, and the Influences section of Profile). `crud.tsx` still provides `useUnsavedChanges` for them and for `site-settings-panel.tsx`.

## Ad-hoc styles

Eight `rounded border p-2` remain, all in `frontend/components/admin/media-library.tsx` (the picker used by `ImageField` and the rich-text editor). Not removed in this batch.

## Backend additions

None in this batch. Two backend gaps are recorded below instead of adding migrations.

## Test counts

| Suite | Start of batch 2 (6b batch 1 end) | End of batch 2 |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 205 OK | 205 OK |
| Unit (vitest) | 75 pass | 83 pass (+3 case-study model, +5 Work and gallery review component tests) |
| E2E (Playwright, production build, fresh fixture) | 82 pass | 84 pass (+ gallery 3 photos, + media batch, + Work path, − the replaced gallery-upload spec) |

Checks at the end of batch 2: `manage.py check` clean; `makemigrations --check` no changes; `npm run lint` 0 warnings; `tsc --noEmit` clean; `npm run gen:api:check` passes (with the backend environment); production build with the fixture up passes. `grep -rn "window.confirm"` in `components` and `app` returns nothing.

## Fixes made along the way

- Multi-file uploads: the CSRF token is single-use, so a token is fetched per file (gallery and media). A shared token rejected every file after the first.
- Insights publish goes through the backend publish workflow, which saves the draft first.
- The Insights schedule switch (batch 1).

## Commits (batch 2)

- `8ef8973` Insights follow-ups (cover thumbnail, Preview, + New topic)
- `4b2f25b` Media batch review (shared review components)
- `d9a089e` Gallery editor (Photos and Albums)
- `5ae6d5a` Gallery tests (3 photos with their own alt; fixture reads each upload's alt)
- `8186606` Work model and unit tests
- `32aa8c5` Work editor and list (old portfolio editor removed)
- `e188c0e` Work tests (case-study path; portfolio spec updated)
- `2a16c51` Component tests (Work, gallery review), media batch e2e, screenshots

Batch 1 commits: `ee9c084`, `9671f0a`, `6d9f5de`, `4f783fe`, `ddf7bb3`.

## Still to do

1. Experience: four tabs (Jobs, Education, Skills, Credentials); an organisation combobox with inline create; credentials with the verified toggle and the hidden-link hint; import under "More".
2. Initiatives: stage select with hints; Teaching, Speaking and Media tabs.
3. Services: ListView editor; label `contribution` as "Summary"; related projects; enquiry type.
4. Inbox: ListView with filters; side panel; Reply by email (mailto with "Re: …"); read, archive, retry.
5. Profile, Contact and display: rebuild on the shared fields; a résumé PDF section; a test that no status or publish-time fields appear.
6. Dashboard "Recently edited": map the real audit shape; an e2e test with fixture data in that shape.
7. Settings: remove leftover breadcrumbs in the Security, Stats and Privacy panels.
8. Clean-up: delete career, professional and editorial editors after their rebuilds; remove the eight ad-hoc styles in `media-library.tsx`; check every "View on site" link points at the new public URLs.
9. Screenshots of the gallery grid and side panel, the albums tab and an existing case study.
10. Album cover (needs a backend field and migration).

## Unsure items

1. **Album covers** are not supported: the Album model has no cover field. The Albums tab says so. Adding one needs a migration, which I did not add.
2. **Work "Independent / Team" label** has no backend field, so it is not in the form. Storing it would need a field or a migration.
3. **Work SEO title and meta description** have no backend fields, so they are not in MoreOptions. Adding them would need a migration.
4. **Work "Preview"** renders the preview endpoint's title, summary, sections and approved metrics. I did not check the endpoint's full response shape against every field.
5. **Work sections**: "Features" and "Engineering decisions" are custom sections with their own titles. The public page shows them under those titles, but I did not check the public page's layout for custom sections.
6. **Gallery entry titles** are taken from the first 120 characters of the alt text (the backend requires a title), with a random suffix on the slug.
7. **Gallery person notice** is information only, as specified. I did not check whether any other place needs it.
8. **Publish all in the gallery** creates entries as drafts first, then publishes them in one batch. If the publish step fails, the photos stay as drafts and the page says so.
9. **Media batch alt text** is per file (as requested). Caption, credit and visibility are also per file.
10. **Existing cover thumbnails** come from the media library list (all pages, loaded once), because the media detail has no GET.
11. **Autosave** still runs only for existing Insights articles.
12. **The gallery person notice** and the people-consent rule from the earlier gallery work: consent was removed in Phase 3 and is not reintroduced here.

## Batch 3 progress (in progress; not final)

Done so far in batch 3:

- Backend: work type, search title and description, album cover, attention reasons `missing_project_meta` and `missing_album_cover`; migration 0037; tests (`backend/tests/test_phase6b_backend.py`). Backend suite 210 OK at the time of the commit `1137580`.
- Work editor: work type select; search title and description with counters in MoreOptions. Public `/work` and the case study show the work type badge; metadata uses the search fields when set.
- Gallery: new slugs from caption or alt text (no random suffix; -2, -3 on collisions; existing slugs unchanged); album cover via the image picker; album page shows the cover and uses it as og:image. Album cards on `/gallery` still show text links only.
- Experience: rebuilt on the shared fields with four tabs (Jobs, Education, Skills, Credentials). The organisation combobox creates new organisations on save; the Organisations tab is gone. Confidential fields under More options; credential image, verification URL and Verified switch with the unverified-link hint; import under More. `career-editor.tsx` deleted.
- E2E: `tests/e2e/specs/experience-editor.spec.ts` passes (job with a new organisation published and shown on `/experience`; credential link hidden until Verified).

Still to do (batch 3): Initiatives (tabs and stage hints), Services, Inbox, Contact and display, Influences rebuild, Dashboard "Recently edited" fix, Settings breadcrumbs, attention e2e for "scheduled" and "private_media_in_use", clean-up (delete `professional-editor.tsx`, `editorial-editor.tsx`, `contact-inbox.tsx`, `site-settings-panel.tsx`, `publishing-readiness-panel.tsx`, `crud.tsx`; replace the eight `rounded border p-2` styles), "View on site" link check, unit tests for the Experience editor, and screenshots for the new screens.

Unsure items so far: the Experience skills tab has no e2e yet; the Experience editor uses the existing form layout (not EditorShell), so the shared action bar is not used there.
