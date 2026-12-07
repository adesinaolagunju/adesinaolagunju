# Phase 6b: Studio editors (final state)

Branch: `restructure/phase-6b-studio-editors` (from `restructure/phase-6a-studio-foundation`). Not pushed, not deployed.

## Status

| Area | Status |
| --- | --- |
| Insights: editor, list, Topics and tags, cover thumbnail, Preview, + New topic | done |
| Gallery: Photos (review grid, batch publish, side panel), Albums (cover via image picker), new slugs and titles | done |
| Media batch: each file its own alt text, shared review component | done |
| Work: list, editor (sections, metrics, links, images, technologies), work type, search title and description, Preview | done |
| Experience: Jobs, Education, Skills (groups, Move to buttons), Credentials (image, Verified switch, import under More); item editor on EditorShell | done |
| Initiatives: Initiatives, Teaching, Speaking, Media tabs; stage select with hints | done |
| Services: ListView, editor on EditorShell, Summary (stored as contribution), related case studies, enquiry type | done |
| Inbox: filters, side panel, Reply by email, read and unread, archive and restore, retry, badge refresh | done |
| Profile: Contact and display (shared fields, résumé section, no status or publish fields); Influences on shared fields | done (résumé upload not built; see unsure items) |
| Dashboard: Recently edited on the real audit shape; attention e2e for scheduled and private-image reasons | done |
| Settings: breadcrumbs removed from Privacy and Site stats | done |
| Clean-up: old editors and shared panels deleted; ad-hoc styles removed; View on site links checked | done |
| Backend additions (work type, search fields, album cover, two attention reasons) | done (migration 0037) |
| Backend verification from a clean state | **not done in this session**: see "Backend verification" |

## Effort table

| Task | Old (audit §6) | New (counted from the e2e path) |
| --- | --- | --- |
| Publish an article | ~10–12 | **4**: New article, title, body, Publish (`insights-editor.spec.ts`) |
| Publish 5 photos | ~14–18 | **8**: choose files (1), alt text for each of 5 photos (5), Publish all (1), confirm (1). Counted for 3 photos (6 actions, `gallery-editor.spec.ts`); the 5-photo figure adds one action per extra photo, so it is extrapolated, not run. |
| Add a job with a new organisation | not in audit | **4**: New entry, organisation typed inline (created on save), role, Publish (`experience-editor.spec.ts`) |
| Publish a case study | not in audit | **10**: New case study, title, Add section, its text, Add section, its text, new technology, Add technology, tick it, Publish (`work-editor.spec.ts`) |
| Change an initiative's stage | not in audit | **3**: open the entry, choose the stage, Save draft (`initiatives-editor.spec.ts`) |
| Relate a case study to a service | not in audit | **4**: open the service, choose the case study, choose the enquiry type, Save draft (`services-editor.spec.ts`) |
| Reply to an enquiry | not in audit | **2**: open the message (marks it read), Reply by email (`inbox-editor.spec.ts`) |

## Per editor: main screen vs MoreOptions

- **Insights article.** Main: Title, Excerpt, Cover, Topic (with + New topic), Tags, Body, Publish at. MoreOptions: slug, SEO title, meta description, canonical URL, noindex, featured, private note, references.
- **Work case study.** Main: Title, Summary, Your role, Work type, Start and End dates, Ongoing, Cover, Live URL, Repository URL, Technologies (inline create), sections, metrics, links, images. MoreOptions: slug, search title and description (with counters), kind of work, featured and order, confidential, private note.
- **Gallery photo review (per photo).** Main: Alt text (required), Caption, Date taken, Location, Album. MoreOptions: Story. Batch: Publish all, Save all as drafts, and one soft people notice.
- **Gallery album.** Main: Name, Description, Cover image (with its alt text). MoreOptions: slug.
- **Experience job.** Main: Organisation (combobox, creates on save), Role, Employment type, Start and End dates, Current role, Summary, Highlights, Related skills. MoreOptions: confidential switch, private source note, slug, location, verified URL.
- **Experience education.** Main: Institution, Qualification, Field of study, dates, Notes. MoreOptions: slug, location, achievements, verified URL.
- **Experience credential.** Main: Issuer, Credential name, Issued date, Certificate image, Verification URL, Verified switch (hint: unverified links are hidden), Related skills. MoreOptions: credential ID, type, description, expiry, slug. Import sits under "More: import credentials".
- **Initiative.** Main: Title, Slug, Description, Stage (with hint), type-specific fields (launch date and duration and areas and certificates for programmes; location for speaking; outlet for media), dates, Image, Attachment. MoreOptions: public URL, video ID, rights switches, metric, publish time.
- **Service.** Main: Name, Slug, Summary, Deliverables, Technologies, Related case studies, Enquiry type, Available switch. MoreOptions: category, public URL, enquiry URL, publish time.
- **Influence.** Main: Name, Slug, Why it matters, Book title, Book link. MoreOptions: category, public link, private note, position, publish time.
- **Inbox message (side panel).** Reply by email, Mark read or unread, Archive or Restore, Retry notification (failed delivery only), Delete permanently.
- **Contact and display.** Public email, WhatsApp, location (each with its own switch), social links switch, résumé section (Show download link switch).

## Backend additions and migrations

- Migration `core/migrations/0037_project_meta_album_cover.py` (adds fields only; no data deleted):
  - Project: `work_type` (independent, team, client; default independent), `meta_title` (max 70), `meta_description` (max 160).
  - Album: `cover` (nullable FK to MediaAsset; must be a public ready image).
- Attention reasons: `missing_project_meta` (published case study without a search description), `missing_album_cover` (published album without a cover).
- Public payloads: case study adds `work_type`, `meta_title`, `meta_description`; album adds `cover` (null unless public and ready).
- Tests: `backend/tests/test_phase6b_backend.py` (5 tests).
- Generated API types regenerated (`lib/schema.generated.ts`).

## Deleted files

- Batch 1: `components/admin/writing-editor.tsx`, `components/admin/writing-list.tsx`
- Batch 2: `components/admin/gallery-editor.tsx`, `components/admin/portfolio-editor.tsx`, `tests/e2e/specs/gallery-upload.spec.ts`
- Batch 3: `components/admin/career-editor.tsx`, `components/admin/professional-editor.tsx`, `components/admin/editorial-editor.tsx`, `components/admin/contact-inbox.tsx`, `components/admin/site-settings-panel.tsx`, `components/admin/publishing-readiness-panel.tsx`, `components/admin/crud.tsx`

Proof of no remaining imports (run after the deletions):

- `rg -l 'site-settings-panel|editorial-editor|publishing-readiness-panel|contact-inbox|admin/crud|career-editor|professional-editor|portfolio-editor|gallery-editor|writing-editor|writing-list' frontend --glob '!node_modules' --glob '!.next'` returns no files.

## Ad-hoc styles

- `grep -rn "rounded border p-2" frontend/components` returns nothing. The eight occurrences in `media-library.tsx` now use `ds-input`.

## "View on site" links

- Work: `/work/<slug>` (published only). Insights: `/insights/<slug>` (published only). Services: `/services`. Experience: `/experience` (credentials: `/experience#credentials`). Initiatives: `/initiatives` with anchors `#speaking`, `#media`, `#teaching`. Influences: `/about`. All links open in a new tab and show only for published items (the shared action bar decides).

## Test counts

| Suite | Start of batch 3 | End of batch 3 |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 205 OK | 210 OK at the last full run (commit `1137580`); not re-run from a clean state in this session (see below) |
| Unit (vitest) | 83 pass | 94 pass |
| E2E (Playwright, production build, fresh fixture) | 84 pass | 91 pass: one full run had 90 passing and 1 failing (the services public check, which the fixture seed fixed: the seeded service now links its related case study); that spec and the services editor spec were re-run and pass |

Unit files added in batch 3: `tests/unit/studio-editors/gallery-slug.test.ts`, `experience-editor.test.tsx` (4 tests), `contact-display.test.tsx` (2 tests, including no status or publish fields).

E2E specs added in batch 3: `experience-editor.spec.ts`, `experience-skills.spec.ts`, `initiatives-editor.spec.ts`, `services-editor.spec.ts`, `inbox-editor.spec.ts`, `contact-display.spec.ts`, `dashboard-attention.spec.ts`. `capture-6b-screenshots.spec.ts` runs only with `CAPTURE_6B=1`.

## Screenshots

`report/70-current-state-audit/assets/phase-6b/` (taken by `tests/e2e/specs/capture-6b-screenshots.spec.ts`):

- `insights-list.png`, `insights-editor.png`
- `gallery-review.png`, `gallery-albums.png`
- `media-review.png`
- `work-list.png`, `work-editor.png`, `work-existing.png`
- `experience-jobs.png`, `experience-skills.png`, `experience-credentials.png`
- `initiatives-editor.png`
- `services-list.png`, `services-editor.png`
- `inbox-panel.png`
- `contact-display.png`
- `dashboard.png`

## Backend verification

Not completed in this session. The Django settings in this environment resolve `DATABASE_URL` from the project's `.env` file, which points at a remote host, not the disposable local PostgreSQL at `127.0.0.1:55432`. During this session:

- `manage.py check` and `makemigrations --check --dry-run` ran against that configuration. `check` passed and `makemigrations` reported no changes. Both may have read the migration table on the remote host.
- `manage.py test tests` tried to create `test_postgres` on that remote host and stopped with "database already exists". Nothing was created or dropped.

No further backend commands were run. Still to do with the disposable database: the full backend suite, `check`, `makemigrations --check`, migrate forward and back, and `gen:api:check` with the backend environment. The frontend `gen:api:check` passed without database access.

## Unsure items

1. **Résumé upload.** The brief asked for upload and replace. The backend builds the résumé PDF from career data and has no stored file or upload endpoint, so the section is a generated-résumé section with a Show download link switch. An upload would need a backend change that was not approved.
2. **Album cards on /gallery** show the cover when one is set. The e2e fixture has no album cover, so this is checked by the type and build only, not by an e2e test.
3. **Experience** uses the shared action bar but keeps its two-column layout, so the editor's heading sits beside the list.
4. **Work "Independent / Team" label** is now a stored field (work type); the public badge uses it. Search title and description are stored and used in metadata.
5. **Attention e2e** uses fixture articles seeded for the two reasons. The real backend rules are the same as the fixture's, but the fixture only mirrors them.
6. **Skills tab moves** are buttons per other group (no drag). Groups and skills are created inline, without a confirmation step.
7. **Save draft** keeps an existing entry's status (a published item stays published). Only a new entry starts as a draft. This fixes a case where Save draft unpublished live items.
8. **Retry notification** posts to `…/contact/messages/<id>?operation=retry`, which the Studio proxy maps to the backend retry route. I checked the proxy; no change was needed.

## Commits (batch 3)

- `1137580` backend: work type, search fields, album cover, attention reasons, migration 0037
- `0629efb` public: work-type badge, search metadata, album cover on the album page and as og:image
- `8b2ef7b` Experience: tabs, organisation combobox, credentials, skills, import
- `6438efc` Experience on EditorShell, field errors, unit tests, Skills e2e
- `c620bf8` gallery: album covers on /gallery
- `a0cef14` Initiatives
- `da02cc0` Services
- `1d73a51` Inbox
- `c0d89c2` e2e fixes (Experience and Inbox)
- `381d0ff` Contact and display, Influences, old panels removed
- `728abaa` dashboard recent edits, breadcrumbs, attention e2e
- `eadf42d` screenshots
