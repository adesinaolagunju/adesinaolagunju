# 89 — Phase R8 part 2: the shared Studio list (R8 complete)

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). With report 88, **R8 (Studio shell v2) is complete.**
- **Plan:** `report/72-ui-ux-redesign-proposal/08-admin-studio-restructure.md` §4 (list screens, one shared
  pattern); roadmap row R8.
- **Database:** no migration, no backend change. No deploy, no commit.

---

## 1. What you get

The **Work, Insights, Services and Testimonials** lists now share one layout:

- **Page header:** the title, one line about the screen, and the main button ("+ New case study").
- **Toolbar:**
  - a **search field** (it searches the title and the line under it, for example the topic or category);
  - **filter menus** where they help:
    - Work: Category (when there are two or more) and Featured;
    - Insights: Topic (when there are two or more) and Featured;
    - Services: Category;
    - Testimonials: Featured;
  - **Sort:** recently edited, title A–Z, or status;
  - a **Cards / Table switch**. Each list remembers its choice in this browser. Work and Insights start as cards;
    Services and Testimonials start as a table.
- **Status chips with counts:** All 5 · Live 3 · Scheduled 1 · Draft 1. These are the statuses you see in the
  editors, not the database values, and a chip appears only when something has that status.
- **Cards:** the cover image (or the first letter on a soft tint when there is none), the title, the line
  underneath, the status chip, a ★ when featured, the date, and a **⋯ menu**.
- **Table:** a small thumbnail, the title (a link), the status chip, the date, an Edit button and the ⋯ menu.
- **The ⋯ menu** on every item: Edit, **View on site** (when the item is live), then the list's actions for that
  one item (Publish, Unpublish, Delete, and on Work also Feature and Unfeature).
- **Selecting:** a "Select all" bar sits above the list and stays in view while you scroll. Once something is
  selected it turns green and shows "2 selected", the actions, and "Clear selection".
- **Work also has Feature and Unfeature** as bulk actions (no confirmation, because both are harmless to undo).
- **No matches:** "No items match these filters", with a **Clear filters** button.
- **Empty lists** now show an icon, what the content is for, **where it appears on your site** ("Published case
  studies appear on the Work page, and featured ones on your home page.") and a "+ Add your first …" button.
- **On a phone:** the Cards and Table buttons show icons only (screen readers still hear their names), the filter
  menus share the row, the date column is hidden, and nothing scrolls sideways.

## 2. What was built

| Area | Files |
|---|---|
| The shared list and page header | `frontend/components/admin/ui/list-view.tsx` (rewritten; the old props still work, new ones are optional) |
| Pure helpers: status counts, search, filters, sort, short dates | `frontend/lib/list-view.ts` (new) |
| A remembered choice per list | `frontend/lib/studio-mode.ts` (`useStoredChoice`) |
| Internal menu links now navigate in-app | `frontend/components/ui/menu.tsx` |
| Lists adopted | `work/work-list.tsx` (covers from the media library, categories from the skill groups, Feature/Unfeature), `insights/insights-list.tsx` (covers, topic filter), `services/services-editor.tsx` (category; View on site goes to the service on /services), `testimonials/testimonials-editor.tsx` (photo, role and company) |
| Styles | `frontend/app/globals.css` (the `.studio-list*`, `.studio-card*`, `.studio-empty*` and `.studio-page-*` classes) |

**Notes:**
- Card covers come from the media library list, which the Testimonials editor already used. If that request fails,
  the list still works without thumbnails.
- Private images are never shown as thumbnails.

## 3. Tests

| Check | Result |
|---|---|
| Frontend unit (Vitest) | **300 passed** (291 before; +9). New `tests/unit/list-view.test.ts` covers counts, the three sorts, multi-word search, status and extra filters, and dates. `shared-components.test.tsx` adds 4 tests: the "where" line in an empty list, chips, search and filters with the ★, Cards remembered with an exact title link, and the ⋯ menu running an action on one item. The old status test now clicks "Live 2". |
| Playwright e2e (production build, fixture backend, scratch copy) | **234 passed, 0 failed, 10 skipped** (231 before part 2's spec; 2 of the passes are the scratch-only capture spec). New `studio-lists-r8.spec.ts` has 5 tests: Work cards with ⋯ ▸ Feature (saved, ★ shown, View on site link), Table remembered after a reload, Insights search, Clear filters and bulk Unpublish, an empty Testimonials list, and the phone view. The R8 axe test now also covers Work, Insights and Services in light and dark: **0 serious or critical findings.** |
| Backend | unchanged in this part (321 OK in report 88) |
| `tsc`, `eslint`, `lint:colours` | clean |

**A problem found and fixed:** below 640 px the Cards and Table words were hidden with `display: none`, which also
removed the buttons' accessible names. They are now visually hidden instead, and the phone e2e test checks this.

## 4. Decisions
- **The existing `ListView` was upgraded in place, not replaced.** Every screen that used it gets the new look, and
  the old props keep working.
- **Chips show what you see ("Live", "Scheduled"), not the stored status ("published").** Scheduled items were
  previously counted as Published, which hid them.
- **Feature and Unfeature skip the confirmation.** Publish, Unpublish and Delete still ask first.
- **Gallery, Initiatives and the Experience tabs keep their own layouts for now.** Gallery is a photo grid with
  albums, and Initiatives and Experience are grouped lists. They move to this pattern with the R9 editors
  (proposal §6), where their editors change too.
- **Drag to reorder** (proposal §4: featured, skills, services, links) and **undo after delete** were not built:
  both need the R9 editor work, and undo also needs a soft-delete backend.

## 5. Screenshots (`assets/`)
`01-insights-cards-light.png` · `02-insights-bulk-selection.png` (two selected, green bulk bar) ·
`03-insights-cards-dark.png` · `04-insights-table-row-menu.png` (Table with the ⋯ menu open) · `05-work-cards.png` ·
`06-empty-state.png` (Testimonials) · `07-phone-insights.png` (full page; the bottom bar sits mid-page only because
of the full-page capture).

All are from the fixture backend. Its articles have no covers, so the cards show the letter placeholder.

## 6. Warnings
1. **Not verified in your real Studio.** With your real content, the cards will show your covers. Open Work and
   Insights once.
2. **Build cache:** during this phase, two `next build` runs in a row produced stale CSS: they served the previous version of
   `globals.css` until `.next/cache/turbopack` was deleted. If a style change does not show after a build, delete
   that folder and build again. This was checked: once the cache was cleared, the new rule appeared in the output.
3. Not in R8 (see §4): drag to reorder, undo after delete, and the Gallery, Initiatives and Experience lists.
4. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- **Commit when you are happy.** Nothing from R3, R7 or R8 is committed (nor report 83 and the `.gitignore` change).
- Restart `npm run dev` after pulling.

## 8. Next
**R9 (Studio editors v2):**
- a two-column editor with a side panel and a live preview;
- autosave drafts;
- an organisation merge tool;
- a skills board;
- bulk certificate and gallery upload;
- a timeline editor;
- publish-with-children.

Roadmap row R9 in `report/72-ui-ux-redesign-proposal/15-implementation-roadmap.md`.
