# 93 — Phase R11 part 1: import from LinkedIn and JSON Resume, export everything

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R11 part 1 of 3.
- **Plan:** `report/72-ui-ux-redesign-proposal/11-no-code-product-for-any-owner.md` §3 (import and export); roadmap
  row R11.
- **Database:** no migration. Four new owner-only endpoints (§2). No deploy, no commit.

---

## 1. What you get

**Studio › Settings has a fourth tab, Import & export.** It is also found by searching for "import", "export",
"backup", "LinkedIn" or "JSON Resume".

**Import your résumé.**
- Choose one of these files:
  - **LinkedIn data export.** On LinkedIn, open Settings › Data privacy › Get a copy of your data. Choose the ZIP
    that arrives by email, or one of the files inside it (Positions.csv, Education.csv, Skills.csv,
    Certifications.csv, Honors.csv or Languages.csv).
  - **A JSON Resume file** (`resume.json`, the open format from jsonresume.org).
- The file is read on your server and is not kept. **Nothing is saved yet.** You get a list grouped by kind (jobs,
  education, skills, credentials, awards, languages). Each item shows its details and a badge:
  - **New:** ticked.
  - **Already there:** not ticked. The same job (title, organisation and start year), school and degree, skill,
    credential, award or language is already in your Studio, or appears twice in the file. Tick it to add it anyway.
  - **Can't import:** cannot be ticked, with the reason. For example, "No issue date: add this credential by hand".
    A job, school or credential needs a start or issue date; LinkedIn sometimes leaves it out.
- **Import N as drafts** creates the ticked items as **private drafts**. Nothing appears on your site until you
  publish it. The import is all or nothing: if one item fails, nothing is saved and the message names that item.
- Afterwards you get links to the Studio pages where the new drafts are. Awards and languages also need their switch
  turned on in Features to show on the site.
- **How it maps:**
  - LinkedIn positions and JSON Resume work and volunteering become **jobs** (volunteering is marked "Volunteer").
    Highlights become achievements. A missing end date means a current role.
  - **Organisations** (employers, schools, issuers) are found by name, ignoring case, or created, as the Studio
    forms do.
  - JSON Resume **skills** keep their groups (the group's keywords become skills). LinkedIn skills go into a new
    draft group, "Imported skills". Existing groups are reused by name.
  - **Language levels** are read from the text ("Native or bilingual proficiency" becomes Native). An unclear level
    becomes "Professional working", and the preview shows what the file said, so you can correct it.
  - **Dates** keep the precision the file gives (2019, March 2019 or 4 March 2019). Nothing is invented.
  - **Not imported:** the profile basics (name, headline, summary), projects, publications, photos and posts.

**Export.**
- **Download everything:** one JSON file with:
  - all your content, including drafts and private notes;
  - your site's settings (theme, header and footer, home page, site text, pages, features);
  - the list of images with their addresses (the images themselves stay in media storage).

  Sign-in sessions, two-factor secrets, recovery codes, the security log, the edit history log and visit statistics
  are never included. Inbox messages are included only if you tick "Include inbox messages", because they contain
  your visitors' names and emails. The file says what it leaves out.
- **Download résumé:** your public résumé as JSON Resume, which other résumé tools can read. It has only what
  visitors can already see: published jobs (not confidential ones), education, skills in published groups,
  credentials, awards, languages and case studies. Draft organisations are not named.

## 2. What was built

| Area | Files |
|---|---|
| Reading, checking, creating, exporting (backend) | `backend/core/portability.py` (new). Standard library only (`zipfile`, `csv`, `json`). The ZIP reader opens only the six known file names. It refuses a member over 4 MB unpacked, more than 16 MB unpacked in total, or more than 20 matching files. It reads at most the limit even if the ZIP's header lies, and never writes to disk. CSV reading stops after 501 rows. Every text is cut to its field's length; links must be http(s) without credentials. |
| Endpoints (backend) | `backend/core/portability_views.py` (new), routes in `core/urls.py`. All four are owner-only, never cached and excluded from the schema: `POST /api/v1/admin/import/preview` (multipart, writes nothing); `POST /api/v1/admin/import/apply` (one transaction, rolled back on any error, with an `imported` audit event); `GET /api/v1/admin/export?profile=&messages=1`; `GET /api/v1/admin/export/json-resume?profile=`. The import errors are returned as written: they say what is wrong with the file or which item failed. The generic handler would replace them with "Enter a valid value." |
| Export coverage | Every model in the app is either exported (a direct `profile` link, reached through its parent, or site-wide) or listed in `EXPORT_EXCLUDED` with the reason. A test fails when a new model is neither. |
| Proxy | `app/api/studio/import/preview/route.ts` (multipart, CSRF-checked, at most 9 MB); `app/api/studio/import/apply/route.ts` (JSON, CSRF-checked, at most 4 MB, 60-second timeout); `app/api/studio/export/route.ts` (GET; only `kind=all` or `resume`; downloads as an attachment with a checked file name and `nosniff`). |
| Grouping, selection, wording (pure) | `frontend/lib/portability.ts` (new) |
| Screen | `frontend/components/admin/import-export-panel.tsx` (new); the tab in `components/admin/settings-page.tsx` (`?tab=data`); search keywords in `components/admin/studio-nav.ts` |
| e2e fixture | `tests/e2e/fixture-backend.mjs`: a fixed preview for a JSON file, an apply that creates jobs and languages, and both downloads |
| Styles | `frontend/app/globals.css`: `.port-*`, tokens only |

## 3. Tests

| Check | Result |
|---|---|
| Backend | **340 OK** (329 before; +11 in the new `tests/test_portability.py`). Reading: dates at every precision and the ones refused; every JSON Resume section; a LinkedIn ZIP with notes above the header and files that are ignored; a member too large once unpacked, too many members, a CSV with 5,000 rows, broken JSON, wrong formats; browser data checked again (a bad date, a `javascript:` link, an unknown level or kind). API: the preview marks new, duplicate and problem items and writes nothing; the apply refuses a bad item and saves nothing, then creates only drafts, reuses an organisation whose name differs in case and reuses skill groups, and a second preview of the same file finds nothing new; the export has the content and leaves out security data and messages (unless asked); every model is classified; the résumé export has only public content and imports back into another profile; bad requests and anonymous downloads are refused. `test_ci_permissions` now counts 74 mutation endpoints (+2) and checks that both new ones refuse anonymous and non-owner callers. `makemigrations --check`: no changes. `gen:api:check`: up to date. The ZIP limits were tightened after the first full run; the full suite was re-run afterwards (§6.2). |
| Frontend unit (Vitest) | **341 passed** (336 before; +5 in `tests/unit/portability.test.tsx`): grouping and the first selection; the summaries; the file check and download links; the panel reading a file, showing the three states, sending only the ticked item and linking to the result; a file the server cannot read and a wrong file type. |
| Playwright e2e | New `import-export-r11.spec.ts` (3 tests): read, review, import and follow the link to Jobs; an unreadable file, the inbox option, a real download with its file name, and a refused `kind`; axe on the review in light and dark: **0 serious or critical findings.** **Full suite: 256 passed, 0 failed, 10 skipped.** |
| `tsc`, `eslint`, `lint:colours` | clean |

## 4. Decisions
- **The file is read on the server, not in the browser.** Python's standard library reads ZIP and CSV safely, with
  limits, and the same code is tested in one place. The browser only uploads it.
- **Two steps, and all or nothing.** The preview writes nothing. The import re-checks every item sent back (it may
  have been changed in the browser) and saves all of them or none.
- **Everything imported is a draft.** The organisations it creates are published, as the Studio forms create them:
  an organisation only shows through the entries that use it, and those are drafts.
- **No dates are made up.** A job, school or credential without a date cannot be imported. The model needs one, and
  a guessed date would be false.
- **Inbox messages are left out of the export by default.** They are other people's personal data.
- **The export is JSON, not a ZIP with the images.** The images are already in media storage, and the file lists
  them. A ZIP with every image would be large and slow to build on the server.
- **Not built in this part:** importing the profile basics (it belongs in the setup wizard, part 3), restoring from
  an export file (an import of the full export is a bigger job with its own safety questions), DOCX résumé export,
  and theme export on its own.

## 5. Screenshots (`assets/`)
- `01-import-export.png`: the whole tab, with "Which files work?" open.
- `02-import-review.png`: the review list with all three states.
- `03-import-done.png`: after importing, with the links and the Features note.
- `04-import-review-dark.png`
- `05-import-review-phone.png`

All are from the fixture backend, whose preview is fixed (§2).

## 6. Warnings
1. **e2e full run: 256 passed, 0 failed, 10 skipped** in 13.4 minutes (252 before, plus the 3 new tests and the
   scratch-only capture spec).
2. **The ZIP limits were tightened after the full backend run:** a total of 16 MB unpacked, at most 20 matching
   files, and CSV reading stops after 501 rows. Both `tests.test_portability` (11 OK) and the **whole backend suite
   (340 OK)** were re-run afterwards. The e2e run uses the fixture backend, so these limits do not affect it.
3. **Not tried with your real LinkedIn export.** LinkedIn changes its file layout from time to time. The reader
   finds columns by name and skips notes above the header, but check the preview carefully the first time. If a
   section comes in empty, send me that CSV's first line (the column names only, no personal data).
4. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- Optional: try an import with your LinkedIn export. The preview saves nothing, so it is safe to look.
- Download a full export once as a backup.
- Commit when you are happy.

## 8. Next: R11 part 2
- the primary-profile flag in the database, so `SITE_PROFILE_SLUG` becomes an optional override;
- Domain & URLs and "send new messages to" settings in the Studio (secrets stay in the environment);
- a Profiles list with delete, for the leftover debug profiles.

Part 3: the first-run setup wizard (with a one-time setup token) and in-app help.
