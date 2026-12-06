# Phase 6b: Studio editors (partial: Insights complete)

Date: 2026-12-06. Branch: `restructure/phase-6b-studio-editors` (from `restructure/phase-6a-studio-foundation`). Not pushed, not deployed.

## Status

This phase was asked to rebuild eight editors and clean up. This turn completed one: **Insights** (article editor, article list, Topics and tags). The other seven editors (Gallery, Work, Experience, Initiatives, Services, Inbox, Contact and display) were not started, and the clean-up, the 6a follow-ups (Recently edited mapping, Settings breadcrumbs, per-file alt text in media upload) were not started either. The rules for this phase say to stop cleanly after a completed editor and report what is left. That is what this report does.

## Effort table

| Task | Old (audit §6) | New (counted in the e2e path) |
| --- | --- | --- |
| Publish an article (title, body, publish) | ~10–12 actions | **4** (New article, title, body, Publish) — `tests/e2e/specs/insights-editor.spec.ts` |
| Publish 5 photos | ~14–18 actions | not measured (Gallery not rebuilt) |
| Add a job with a new organisation | not in the audit | not measured (Experience not rebuilt) |
| Publish a case study | not measured in the audit | not measured (Work not rebuilt) |

The article count is the spec's own action list; it is asserted to be four steps, and the page is then checked at `/insights/<slug>`. Topic, cover and tags are optional and were not used in that path.

## Insights (done)

- Editor: `frontend/components/admin/insights/insights-editor.tsx`, routes `/admin/insights`, `/admin/insights/new`, `/admin/insights/[id]`.
- Main screen: Title, Excerpt, Cover (ImageField), Topic (select), Tags (checkboxes plus inline new tag), Body (existing rich-text editor; autosave on existing articles through the existing autosave endpoint), Publish-at field, action bar.
- Action bar (EditorShell): Save draft, Publish (saves the draft first, creating the article if needed, then calls the backend publish workflow — the backend publishes only through that endpoint), Unpublish (confirmed), Schedule…, View on site (only when live: `/insights/<slug>`).
- MoreOptions (closed by default): slug (SlugField, follows the title until edited), SEO title, meta description with a counter against 155, canonical URL, noindex, featured, private note, references (label + link, repeatable).
- History: revisions list with restore (confirmed).
- Archive (confirmed, destructive).
- Field errors from the envelope are shown next to their field (`aria-invalid`, `aria-describedby`).
- 409 opens ConflictDialog with "Copy my changes" and "Reload latest".
- List: `components/admin/insights/insights-list.tsx`, ListView with search, status filter, sort, paging, row link to the editor, bulk Publish / Unpublish / Archive (each confirmed), empty state with "Write your first article". Second tab "Topics & tags": list, delete (confirmed), create form (name, slug under More options, description for topics, status).
- Deleted: `components/admin/writing-editor.tsx`, `components/admin/writing-list.tsx` (no imports left; `grep` confirms).

## Tests

- Component tests (`tests/unit/studio-editors/insights-editor.test.tsx`, 5): MoreOptions collapsed by default; slug generated from title; required-field error shown next to the field (`aria-invalid`, `aria-describedby`); 409 opens ConflictDialog; meta description counter.
- E2E (`tests/e2e/specs/insights-editor.spec.ts`): the four-step article path to the public page.
- Fixture: derives plain text and HTML from the saved body, like the backend does.

## Screenshots

`report/70-current-state-audit/assets/phase-6b/`: `insights-list.png`, `insights-editor.png`. The other editors were not built, so there are no screenshots for them. The capture spec is `tests/e2e/specs/capture-6b-screenshots.spec.ts` (`CAPTURE_6B=1`).

The editor screenshot showed one defect (a "Schedule for later" switch that was on for every dated article and duplicated the publish-time field). It was removed in `6d9f5de`.

## Test counts

| Suite | Phase 6a end | Phase 6b end |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 205 OK | 205 OK (no backend changes) |
| Unit (vitest) | 70 pass | 75 pass (+5 Insights editor) |
| E2E (Playwright, production build, fresh fixture) | 81 pass | 82 pass (+1 article path; 6a spec fixed for an ambiguous heading) |

Checks: `manage.py check` clean; `makemigrations --check` no changes; `npm run lint` 0 warnings; `tsc --noEmit` clean; `npm run gen:api:check` passes (with the backend environment, `BACKEND_PYTHON` set); production build (backend up) passes.

## Deleted files (this phase)

- `frontend/components/admin/writing-editor.tsx`
- `frontend/components/admin/writing-list.tsx`

Still in use and therefore not deleted yet (to be replaced with their editors): `career-editor.tsx`, `portfolio-editor.tsx`, `professional-editor.tsx`, `editorial-editor.tsx`, `gallery-editor.tsx`, `crud.tsx` (its `useUnsavedChanges` is still used by those editors and by `site-settings-panel.tsx`), `publishing-readiness-panel.tsx`, `site-settings-panel.tsx`, `contact-inbox.tsx`.

## Ad-hoc styles

Not cleaned up. The old editors still contain `rounded border p-2` and similar classes (for example `media-library.tsx` and the career and portfolio editors). The new Insights files use `ds-*` classes only.

## Backend additions

None in this phase.

## Still to do

1. Gallery: drag-and-drop batch upload with per-photo alt, caption, date, location, album, story; batch publish and drafts; album tab; select-many actions; the single soft person notice.
2. Work: case study sections (reorderable), metrics, links, images, MoreOptions.
3. Experience: four tabs, organisation combobox with inline create, credentials verified toggle, import under "More".
4. Initiatives: stage select with hints, teaching, speaking, media tabs.
5. Services: ListView editor, "Summary" label for `contribution`, related projects.
6. Inbox: ListView with filters, side panel, Reply by mailto, read and archive, retry.
7. Profile, Contact and display: rebuild on shared fields, résumé PDF section, and a test that no status or publish-time fields appear.
8. Dashboard "Recently edited": map the real audit shape (from the backend audit view) and add an e2e test.
9. Settings: remove leftover breadcrumbs from the Security, Stats and Privacy panels.
10. Media upload: per-file alt text (6a unsure item 4).
11. Clean-up: delete the replaced editors after their rebuilds, remove remaining ad-hoc styles, and "View on site" links for each editor.
12. Screenshots of each editor list and edit screen.

## Unsure items

- The cover field shows only the attached media id after an article loads (no thumbnail); choosing an image shows it. Loading the existing cover's details would need one more request.
- Topics are created on the Topics and tags tab only; there is no inline topic creation from the article editor.
- The Insights list shows the topic name from a separate categories request; topics that are deleted show "No topic".
- "Preview" is not in the action bar; the old editor had a preview. Not needed for the article path, but it was a feature.
- Autosave runs for existing articles only, every ~1.8 s after a change, through the existing autosave endpoint. The status line is the rich-text editor's.
- Publish always goes through the publish workflow, so a publish creates a second revision.
- The fixture's article create always stores a draft (the real backend behaves the same way). The article path test relies on the publish step.

## Commits

- `ee9c084` Insights editor, list, Topics and tags; old writing editor removed
- `9671f0a` Insights tests; article path e2e; fixture derives text from the body
- `6d9f5de` schedule switch removed; screenshots
- `4f783fe` 6a spec heading fix (ambiguous match after the site goes offline)
