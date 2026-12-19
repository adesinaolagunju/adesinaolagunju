# 92 — Phase R9 part 3: timeline editor, bulk certificates, batch photo details, draft recovery, publish with topic

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R9 part 3 of 3.
- **Plan:** `report/72-ui-ux-redesign-proposal/08-admin-studio-restructure.md` (Profile, Experience, Gallery and
  editor rows); roadmap row R9; report 91 §8.
- **Database:** no migration and no new endpoint. One backend change: the order of the home page's journey (§2).
  No deploy, no commit.

---

## 1. What you get

**Profile › Timeline is now a timeline.**
- Milestones sit on a vertical line, **oldest first by date**; undated ones go last. The About page uses the same
  order, and now so does the home page's journey block (§2).
- Each card shows the date at its precision ("2019", "March 2019", "4 March 2019"), the status badge, and a lock
  with "Private" for private milestones (their dot is dashed).
- **"+ Add a milestone here"** sits between every two milestones, with "before the first" and "after the last" at
  the ends. The new milestone starts with a year that fits there: the middle year when there is a gap (2012 and 2020
  give 2016), otherwise the earlier year. After the last one it suggests this year.
- The button and dialog say "Add a milestone" and "Edit milestone".

**Experience › Credentials: "Add several certificates".**
- Drop several certificate images (or choose files). Each becomes a row with a thumbnail and fields for the
  **name** (taken from the file name), the **issuer** (pick an existing organisation or type a new one) and the
  **year issued** (optional).
- **Create N drafts** uploads each image and creates a **private draft** credential with the image attached. A new
  issuer becomes an organisation, as in the single-credential form.
- A row without a name, or with an impossible year, is flagged before anything is sent. A row that fails on the
  server stays in the table with the reason; the others are created and leave the table.
- Files that are not JPEG, PNG or WebP are listed and skipped.

**Gallery upload: one album and location for the whole batch.**
- With two or more photos waiting for review, a box "For every photo in this batch" offers **Album for all photos**
  and **Location for all photos**, each with an Apply button. Each photo can still be changed afterwards.
- Alt text stays per photo on purpose: every picture needs its own description.

**Work editor: unsaved changes survive a closed tab.**
- While a case study has unsaved changes, a copy is kept in **this browser only** (localStorage), a moment after the
  last change. Nothing is sent anywhere.
- When the case study opens again and the copy differs from the saved version, a box **"Unsaved changes found"**
  says when the copy was made and offers **Restore them** or **Discard**. If the case study was saved since then,
  it says so (restoring replaces those changes with your copy until you save again).
- Saving or deleting removes the copy. Copies older than 14 days are ignored.

**Insights: publishing an article publishes its draft topic too.**
- Before, an article published under a draft topic showed without its topic. Now **Publish** first publishes the
  topic, then the article, and the message says "The topic “Essays” was published too."
- The side panel's checks warn in advance: "The topic “Essays” is a draft. Publishing the article publishes the
  topic too." The hint under Topic says the same.
- If the topic cannot be published, the article is not published either, and the message says why.

## 2. What was built

| Area | Files |
|---|---|
| Timeline order, date wording, suggested year (pure) | `frontend/lib/timeline.ts` (new) |
| Timeline editor | `frontend/components/admin/profile-page.tsx`: `TimelineView` for the `timeline` section; `open()` takes a starting year; "Add a milestone" / "Edit milestone" |
| Home page journey order (backend) | `backend/core/home_views.py`: milestones ordered by year, month, day (undated last), then position, the same as `identity_views.py`. Before, they were in saved order. |
| Bulk certificates | `frontend/components/admin/experience/credential-bulk-upload.tsx` (new); `experience-editor.tsx` exports `resolveOrganisation` and renders the component on the Credentials tab |
| Drop zone title | `frontend/components/admin/photos/upload-parts.tsx`: optional `title` on `DropZone` ("Drop certificate images here") |
| Batch album and location | `frontend/components/admin/gallery/photos-tab.tsx`: `BatchDefaults` |
| Draft recovery | `frontend/lib/draft-recovery.ts` (new): `readDraft`, `writeDraft`, `clearDraft`, `draftTime`, `useDraftRecovery` (keys `studio:draft:<editor>:<id>`); wired into `work-editor.tsx` |
| Publish with topic | `frontend/components/admin/insights/insights-editor.tsx`; `frontend/lib/editor-checks.ts` (`topic_draft` check) |
| e2e fixture | `tests/e2e/fixture-backend.mjs`: a new identity section keeps the dates it is created with; the admin album list returns the fixture's albums (it returned none) |
| Styles | `frontend/app/globals.css`: `.cert-*`, `.timeline-*`, `.batch-defaults*`, `.draft-recovery`, tokens only |

## 3. Tests

| Check | Result |
|---|---|
| Backend | **329 OK** (328 before). New test in `tests/test_home_layout.py`: milestones saved in the opposite order to their dates come back by date on the home page, undated left out of the first three. It fails on the old order. `makemigrations --check`: no changes. `gen:api:check`: up to date. |
| Frontend unit (Vitest) | **336 passed** (326 before; +10). New `tests/unit/studio-tools-r9c.test.ts` (8): timeline order, date wording, suggested years; draft storage write, read, clear, expiry and bad data; the time wording; certificate rows and their checks; the draft-topic check. The Insights editor test adds publishing an article whose topic is a draft (the topic is published first, with its revision, and the message says so). The Experience editor test adds the whole bulk flow: a rejected PDF, a row without a name blocking the send, then two credentials created with their images, issuer and year. One older Work editor test that types a lot got a 15-second timeout: it takes about 2.5 s alone and once passed 5 s while the whole suite ran. |
| Playwright e2e | New `studio-tools-r9c.spec.ts` (5 tests): the timeline order and adding a milestone between two (year 2016 suggested, lands in the middle); two certificates created as drafts with the issuer organisation created; a photo batch given one album and location; unsaved case-study edits offered back after a reload, restored, saved with Ctrl+S, and the copy gone; axe on the timeline and the certificate table in light and dark: **0 serious or critical findings.** **Full suite: 252 passed, 0 failed, 10 skipped** (see §6.1). |
| `tsc`, `eslint`, `lint:colours` | clean |

## 4. Decisions
- **The timeline is ordered by date, not by dragging.** The public pages already sort milestones by date, so a
  drag order would not show anywhere. Reordering in this section is replaced by choosing where to add.
- **Bulk certificates become private drafts.** Each one should be checked (link, verification) before it is shown.
- **Draft recovery is per browser and only in the Work editor for now.** The hook is generic. The Insights editor
  already autosaves to the server, so the next candidates are the other editors.
- **Publish-with-children is done in the browser,** not as a backend endpoint: it is two requests, the topic first.
  If the article then fails, the topic stays published, which is harmless.
- **Not built:**
  - a category or icon per milestone (needs a migration);
  - moving the Gallery and Initiatives lists to the shared list (they open in dialogs; report 91 §4);
  - draft recovery in the other editors.

## 5. Screenshots (`assets/`)
- `01-timeline-editor.png`: three added milestones (one draft, one private) around the fixture one.
- `02-bulk-certificates.png`: three certificates, one flagged for a missing name.
- `03-photo-batch-defaults.png`
- `04-draft-recovery.png`

All are from the fixture backend, with data added by the capture spec.

## 6. Warnings
1. **e2e full run:** the first attempt is not counted. The laptop went into suspend partway through, and the 8
   failures up to test 179 were timeouts and "Failed to fetch" errors in specs this phase did not touch. **The clean
   re-run had 252 passed, 0 failed and 10 skipped in 13.8 minutes** (246 before, plus the 5 new tests and the
   scratch-only capture spec).
2. **Not verified in your real Studio.** Try the bulk upload with two or three real certificates first, and check the
   timeline's suggested years.
3. **The home page journey order changed:** it now shows the three earliest public milestones by date, as the About
   page does. Before, it showed the first three in saved order. If you would rather show the most recent three, say so.
4. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- Check the home page journey order (§6.3).
- Commit when you are happy.

## 8. Next
R9's roadmap items are all built, but some only in the main editors. Next on the roadmap (report 72 §15):
**R11, no-code productisation** (primary profile, domain and notification settings, setup wizard, JSON Resume and
LinkedIn import, full export, in-app help), then **R12, polish and launch**.

Left over from R9, to fold in where convenient:
- the side panel and live preview, and draft recovery, for the editors that do not have them yet (part 1 covered
  Work and Insights);
- a category or icon per milestone (migration);
- organisation logos, once there is a public display for them.
