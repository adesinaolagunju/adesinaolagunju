# 90 — Phase R9 part 1: the editor side panel, live preview and Ctrl+S

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R9 is split into three parts; this is part 1.
- **Plan:** `report/72-ui-ux-redesign-proposal/08-admin-studio-restructure.md` §5–6 (editors), roadmap row R9.
- **Database:** no migration. One backend change, read-only (§2). No deploy, no commit.

---

## 1. What you get

The **case study (Work)** and **article (Insights)** editors now use two columns:

- **On the left, the content:** the same form as before.
- **On the right, a side panel that stays in view while you scroll.** It has two tabs, and the editor remembers
  which one you used last.
  - **Details**
    - **Checks.** What would make the public page weaker, fixes first, then a one-line verdict ("Ready to
      publish." or "2 things to fix before publishing."). The checks cover:
      - sections that are still drafts;
      - a missing summary, excerpt, category or topic;
      - a missing cover, or one that is private or under 1200 px wide;
      - results (metrics) that are not approved;
      - a confidential case study;
      - the search description's length;
      - an article's word count and reading time.
    - **Cover:** the cover image, moved here from the form.
    - **Homepage:** Featured, and the featured order (shown only when Featured is on).
    - **Search and sharing:** the search title and description, moved here from More options. Under them:
      - **a search result preview**: address, title and description, trimmed the way search engines trim them;
      - **a link preview card**: how the page looks when shared, with the cover.

      Both previews update as you type.
  - **Preview**
    - The **saved** case study or article, drawn by the same code as the public page and in your site's theme, with
      a "Preview of the saved version. Not public." band at the top.
    - **Desktop / Phone** buttons. Desktop lays the page out at 1024 px and scales it to fit the panel; Phone shows
      it at 390 px.
    - **Refresh**, and **Open** (the preview in a new tab).
    - The preview **reloads by itself after every save** (including an article's autosave).
    - While you have unsaved changes it says so: "The preview shows the last saved version; press Ctrl S to save."
    - Links inside the preview open in a new tab, so the editor is never replaced.
- **Ctrl+S (⌘S on a Mac) saves and keeps you on the page.**
  - It keeps the status: a draft stays a draft, and a live item stays live, with any scheduled time unchanged.
  - The buttons work as before: Publish and Update still take you back to the list.
  - A small "Ctrl S saves" hint sits at the end of the action bar. It is hidden on phones and touch screens.
- **Below 1100 px wide** the panel sits under the form.

**A bug fixed on the way: sections you added in the Studio never showed on the public page.** New sections were
saved as drafts, and nothing in the editor could publish them. Now:

- every section has a **"Show … on the page"** switch;
- new sections start switched on;
- when sections with text are still drafts, the Checks say so ("1 of 2 sections is a draft and will not show on the
  page") and offer **"Show all sections on the page"**.

The admin preview also used to show draft sections, unapproved results and private links, so it did not match the
public page. It now shows only what the public page would show (§2).

## 2. What was built

| Area | Files |
|---|---|
| Side panel and preview frame | `frontend/components/admin/ui/editor-panel.tsx` (new: `EditorColumns`, `PreviewPane`) |
| Panel cards, checks list, search and share previews | `frontend/components/admin/ui/side-panel.tsx` (new) |
| The checks (pure) | `frontend/lib/editor-checks.ts` (new) |
| Editor shell | `frontend/components/admin/ui/editor-shell.tsx`: optional `panel` prop (without it the old layout is unchanged), Ctrl+S with an optional `keySave` action, `isSaveShortcut`. The action bar now sits under the top bar instead of behind it (it used `top: 0`). |
| Preview pages | `app/(admin)/admin/embed/work/[id]/page.tsx` and `app/(admin)/admin/embed/insights/[id]/page.tsx` (new). They are outside the Studio layout: the published theme, no site header or footer, no analytics. `components/admin/preview/embed-frame.tsx` and `preview-link-guard.tsx` (new). |
| Reading the saved draft on the server | `frontend/lib/admin-preview.ts` (server only: the session cookie and the internal secret, never cached) and `frontend/lib/admin-preview-shape.ts` (pure: fills the admin article preview into the public reading shape) |
| Public pages split for reuse | `components/public/portfolio-pages.tsx`: `CaseStudyPage` now fetches and renders the new `CaseStudyView`. `components/public/article-pages.tsx`: `ArticleDetail` renders the new `ArticleView`. The public output is unchanged. |
| Framing allowed only for the preview pages | `frontend/next.config.ts`: `/admin/embed/*` gets `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`. Every other page keeps `'none'` and `DENY`. |
| Editors | `work/work-editor.tsx` and `insights/insights-editor.tsx`: the panel, Ctrl+S, the section switch; cover, featured and search fields moved to the panel |
| Backend, read-only | `core/portfolio_serializers.py`, `AdminPreviewProjectSerializer`: applies the public visibility rules to the children (published sections, approved results, public links, public and ready images) and adds `classification`, `work_type`, the meta fields and the app fields. The API schema is unchanged. |
| Styles | `frontend/app/globals.css`: `.editor-*` and `.preview-embed-note`, tokens only |

## 3. Tests

| Check | Result |
|---|---|
| Backend | **323 OK** (321 before). New `tests/test_editor_preview_r9.py`: a draft project's preview hides draft sections, unapproved results and private links, is `private, no-store` and needs a session. `makemigrations --check`: no changes. `gen:api:check`: up to date. |
| Frontend unit (Vitest) | **315 passed** (300 before; +15). New `tests/unit/editor-checks.test.ts` (13): the work and article checks, the description length, ordering, trimming, text length, `isSaveShortcut` and the article shape. The editor tests add 2: Insights shows its checks and saves with Ctrl+S without leaving; Work starts new sections switched on, "Show all sections" works, and Ctrl+S on a live case study saves in place with the sections published. The meta counter test now expects /160. |
| Playwright e2e (production build, fixture backend, scratch copy) | New `studio-editors-r9.spec.ts`, 5 tests: the panel sits beside the form and its previews follow typing; the Preview tab shows the saved case study and reloads after Ctrl+S (with the URL unchanged and the tab remembered); the article preview in the site theme; the frame headers (embed pages SAMEORIGIN, the Studio still DENY); axe on both editors in light and dark: **0 serious or critical findings.** **Full suite: 241 passed, 0 failed, 10 skipped** (see §6.1). |
| `tsc`, `eslint`, `lint:colours` | clean |

## 4. Decisions
- **The preview shows the saved version, not unsaved typing.** It is drawn on the server by the public page code,
  with your session, so it matches the public page exactly. Ctrl+S makes saving one keystroke, and the article
  editor autosaves anyway. A live preview of unsaved text would need a second rendering path; not worth it now.
- **The preview is a same-origin frame** on a page built for it (`/admin/embed/...`). Only those pages may be framed,
  and only by the site itself.
- **New sections start shown.** Adding a section and writing in it means you want it on the page. Sections already
  saved as drafts stay drafts until you switch them on, or press "Show all sections on the page".
- **Ctrl+S keeps the status and stays on the page.** The Publish and Update buttons keep their current behaviour
  (back to the list), so nothing you are used to changes.
- **Only Work and Insights get the panel for now.** The other editors keep the old layout (the shell's `panel` prop
  is optional). Experience, Gallery and Initiatives change in parts 2 and 3.
- **The old full-page preview pages still exist,** but the toolbar's Preview button is gone where the panel exists:
  the panel replaces it, and its Open link gives a full tab.

## 5. Screenshots (`assets/`)
- `01-work-details-light.png`: Work editor, Details tab.
- `02-work-checks-draft-section.png`: a section switched off, so the Checks offer "Show all sections on the page".
- `03-work-preview-desktop.png`: Preview tab, Desktop.
- `04-work-preview-phone-dark.png`: Studio dark mode; the preview stays in the site's theme.
- `05-insights-details-dark.png`
- `06-insights-preview-unsaved.png`: the unsaved-changes note.
- `07-work-panel-phone.png`: on a phone, the panel sits under the form, and the Ctrl S hint is hidden.

All are from the fixture backend. Its case study and article have no cover images.

## 6. Warnings
1. **e2e:** the first full run had 240 passed, **1 failed** and 10 skipped. The failure was the R8 axe test (14 axe
   runs) timing out at 30 s. It was not an accessibility finding: the editor page is larger now. That test and the
   new axe test now allow 90 s. Both specs then passed 39 of 39 over three repeats, and **the clean full run after
   the fix had 241 passed, 0 failed and 10 skipped** (the passes include the scratch-only capture specs).
2. **Check your existing case studies.** If you added sections in the Studio before this change, they are drafts and
   not on your public pages. Open each case study: the Checks show this, and "Show all sections on the page" fixes it
   in one click (then Update).
3. **Not verified in your real Studio.** The preview pages read the backend with your session, the same way the
   existing preview page does. Open one case study, then the Preview tab.
4. **Moved fields:** Cover image, Featured and the search fields are now in the side panel (Details), not in the form
   or under More options.
5. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- **Commit when you are happy.** Nothing from R3, R7, R8 or R9 is committed.
- Restart `npm run dev` after pulling. `next.config.ts` changed.
- Do the check in §6.2.

## 8. Next: R9 part 2
- an **organisation merge tool** (Experience: merge duplicate organisations);
- a **skills board** (skills by group, drag to reorder and move);
- the **Experience, Gallery and Initiatives** lists moving to the shared list pattern.

Part 3: bulk certificate and gallery upload, a timeline editor, and publish-with-children on the backend.
