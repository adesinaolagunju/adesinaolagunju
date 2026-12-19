# 88 — Phase R8 part 1: Studio shell v2, Studio dark mode and Dashboard v2

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). **R8 is not finished:** the shared list pattern (cards or table, bulk
  actions) is part 2.
- **Plan:** `report/72-ui-ux-redesign-proposal/08-admin-studio-restructure.md` §1 (navigation), §2 (top bar), §3
  (dashboard) and §7 (look and feel); roadmap row R8.
- **Database:** no migration. One new read-only backend endpoint (`/api/v1/admin/dashboard`). No deploy, no commit.

---

## 1. What you get

### Sidebar
- **An icon for every screen**, in groups:
  - Dashboard and Inbox (with the unread count) at the top;
  - **Content:** Profile, Experience, Work, Services, Testimonials;
  - **Publish:** Insights, Initiatives, Speaking, Library, Gallery, More content;
  - **Site:** Appearance, Home page, Header & footer, Site text, Pages, Links page, Features;
  - then Media and Settings.
  - Every address is unchanged.
- **Collapse to icons** with the « button. Hovering or tabbing to an icon shows its name. This browser remembers
  the choice.
- The current screen is marked with an accent bar and a tint. The sidebar stays in place while the page scrolls.

### Top bar
- **Where you are:** "Studio / Work".
- **Save state:** "All changes saved", "Working…" while a request runs, or **"Unsaved changes"** (amber) while an
  editor has edits that are not saved.
- **View site ↗**, which opens in a new tab.
- **Notifications (bell):** unread messages and the Needs attention count, each a link. The red number is the total.
- **Studio theme:** Light, Dark or Same as device.
- **Account menu (your initial):** Account settings, Security, Sign out and Sign out everywhere. These were
  previously text buttons in the bar.

### Search the Studio (Ctrl K / ⌘K, or "Search" in the sidebar)
- Type to go to any screen. It also finds words that are not in a screen's name, for example "colours" finds
  Appearance and "2fa" finds Security.
- It can also **create** (New article, New case study, Upload images), open tabs (Site statistics, Certificates,
  Skills…) and run actions (View site, Studio theme, Sign out).
- Every word you type must match the start of a word. This is stricter than the library's fuzzy matching, which put
  "Testimonials" first when you typed "new".

### Studio dark mode
- The whole Studio switches, **including dialogs, menus and tooltips**, because they render inside the Studio.
- It uses the Original dark palette. Your published theme never changes the Studio, so a public palette cannot
  make the Studio hard to read.
- Checked with axe, contrast included, on Dashboard, Inbox, the case-study editor and Appearance, in light and dark:
  **0 serious or critical findings.**

### Phone and tablet (below 1024 px)
- **Menu** opens the full navigation as a drawer from the left.
- **A bottom bar:** Home · Inbox (with the unread count) · **New** (a create menu) · Search · More.
- No sideways scrolling at 390 px.

### Dashboard v2
- **"Good morning, <first name>"**, then three cards:
  - **Site status:** a green or red dot, Go live or Take site offline (unchanged behaviour), and "Edit the look".
  - **Profile strength:** a ring with a score out of 100 and a label (Just started, Getting there, Strong,
    Complete).
    - **Next steps** lists the three missing items worth the most, each a link to where you fix it.
    - "All checks" lists all 11.
  - **Last 7 days:** page views (with "+12% on last week" when there is a comparison), new messages and unread.
- **Needs attention** now shows every reason, coloured by severity (red, amber or blue). Two reasons the backend
  already sent were previously hidden: "Case studies without a search description" and "Albums without a cover".
- **Quick create:** cards for New article, New case study and Upload images.
- **Your content:** a count for each type (case studies, articles, roles, skills, certificates, services,
  testimonials, initiatives, photos), with "N live · N not live" and a bar. Each card links to its screen.
- Latest messages (with an unread dot) and Recently edited sit side by side.

**How profile strength is scored** (weights add up to 100):

| Check | Points |
|---|---|
| Portrait | 15 |
| 3 published case studies | 15 |
| Headline | 10 |
| Biography of 80 characters or more | 10 |
| A published story chapter | 10 |
| A published role | 10 |
| A published article | 10 |
| 5 published skills | 5 |
| A published testimonial | 5 |
| 2 social profiles | 5 |
| A contact email | 5 |

Drafts never count.

### Studio colours
- **All 67 Tailwind palette colours in 28 Studio files now use theme tokens**, so the Studio follows its own light
  and dark mode. Most were `text-red-700`, which is now `text-danger`. Status chips use the muted, heading, success
  and warning tokens.
- **The colour guard is now strict for the Studio too:** `npm run lint:colours` fails on a palette class anywhere.

## 2. What was built

| Area | Files |
|---|---|
| Studio map (groups, icons, palette entries, palette matching) | `frontend/components/admin/studio-nav.ts` (new) |
| Shell: sidebar, top bar, drawer, bottom bar, palette, notifications, menus | `frontend/components/admin/studio-shell.tsx` (rewritten; same exports) |
| Light/dark mode and sidebar state (this browser only) | `frontend/lib/studio-mode.ts` (new) |
| Unsaved-changes store for the save state | `frontend/components/admin/ui/editor-shell.tsx` (`useStudioDirty`) |
| Menu and popover components (Radix) | `frontend/components/ui/menu.tsx` (new), `ui.css`, `index.ts` |
| A themed container for overlays | `frontend/components/ui/portal.tsx` (`PortalHost`) |
| Studio dark tokens; shell and dashboard CSS; soft and scrim utilities | `frontend/app/globals.css` |
| Dashboard v2 and its helpers | `frontend/components/admin/dashboard.tsx`, `frontend/lib/dashboard.ts` (new) |
| Dashboard endpoint | `backend/core/dashboard_views.py` (new), `core/urls.py`, `frontend/lib/studio-allowlist.ts` |
| Palette colours replaced by tokens | 28 Studio files (for example `status-chip.tsx`, `media-library.tsx`, `inbox-page.tsx`, `preview/[id]/page.tsx`) |
| Colour guard strict everywhere | `frontend/scripts/check-colours.mjs`, `tests/unit/ui/check-colours.test.ts` |
| Fixture | `frontend/tests/e2e/fixture-backend.mjs` (`/api/v1/admin/dashboard`) |

**About the endpoint:**
- It returns counts only: content per type (total and published), the strength checklist, and this week's views and
  messages. No names, subjects or message text.
- It runs one aggregate query per content type plus a few checks; a test caps the whole request at 30 queries.
- It is excluded from the public OpenAPI schema, like `overview` and `attention`, so `schema.generated.ts` is
  unchanged.

## 3. Tests

| Check | Result |
|---|---|
| Backend (PostgreSQL 18.7) | **321 OK** (314 before; +7 in `tests/test_dashboard_r8.py`: auth, empty profile scores 0 with every fix link, published and draft counts, strength follows content, drafts do not count, week numbers without private text, query cap) |
| Frontend unit (Vitest) | **291 passed** (285 before; +6: attention grouping and order, next steps, greeting, weekly trend, palette matching, unique nav addresses; the colour-guard test now expects Studio palette classes to fail) |
| Playwright e2e (production build, fixture backend, scratch copy) | **227 passed, 0 failed, 10 skipped**. 2 of the passes are the scratch-only capture spec. New `studio-shell-r8.spec.ts` has 8 tests (palette, collapse, dark mode including menus, save state, notifications, Dashboard v2, axe in light and dark, phone drawer and bottom bar). `studio-foundation` now expects the new order and groups. |
| `tsc`, `eslint`, `lint:colours` | clean (lint:colours is now strict for the Studio) |
| `gen:api:check` | up to date |
| `makemigrations --check` | no changes |
| Build log "warning while optimizing generated CSS" | none |

**Two problems found by the new tests and fixed:**
1. The sidebar Search button's accessible name, "Search the Studio", did not start with its visible text,
   "Search…". axe reported this (label-in-name, which matters for voice control). The name is now "Search the
   Studio", with "the Studio" visually hidden.
2. The top-bar save state was a live region. Editors already announce their own state, so screen readers heard it
   twice. The top-bar indicator is now visual only.

One existing test was adjusted: `design-system-r3.spec.ts` looks up the demo "Notifications" button with
`exact: true`, because the top bar now has its own "Notifications, N new" button.

## 4. Decisions
- **New grouping (Content / Publish / Site).** Inbox moves next to Dashboard; Media and Settings sit at the bottom.
  The Story, Contact & social, Organisations and Résumé screens from the proposal need R9 editor work; their content
  still lives in Profile and Experience.
- **The Studio does not use the published theme.** It has its own fixed light and dark palettes (Original), as
  proposal §7 asks: "without being affected by bad public palettes". The default is "Same as device".
- **No flash, no hydration risk:** the Studio renders only after the session check, so reading `localStorage` on
  first paint is safe.
- **Notifications are computed from existing data** (unread messages and Needs attention). Scheduled posts going
  live, broken links and expiring certificates need backend jobs and are not included.
- **Quick create lists only screens that open straight into a new item** (articles, case studies, uploads). A
  certificate, testimonial or role is created inside a list screen today.
- **Week numbers use the existing aggregate analytics table.** "Page views" stays 0 while analytics is off, as on
  Settings ▸ Statistics.

## 5. Screenshots (`assets/`)
`01-dashboard-light.png`, `02-dashboard-dark.png` (desktop, full page) · `03-editor-dark.png` (case-study editor in
dark mode) · `04-command-palette.png` · `05-account-menu.png` · `06-notifications.png` · `07-sidebar-collapsed.png`
· `08-phone-dashboard.png` (bottom bar) · `09-phone-drawer.png`. All are from the fixture backend.

There are no "before" captures: the old shell was replaced in place.

## 6. Warnings
1. **R8 part 2 is still to do:** the shared list pattern from proposal §4 (search, filters, cards or table toggle,
   bulk Publish, Unpublish and Delete, an empty state with a "Create your first…" button).
2. **Not in this part:**
   - the **Preview** button in the top bar (per-editor live preview is R9);
   - collapsing and pinning sidebar groups;
   - the notification types that need backend jobs (§4).
3. **Not verified in your real Studio** (dev servers not running, not signed in). Open the Studio once and try
   Ctrl K, the theme menu and the phone layout.
4. **This machine:** the reboot cleared `/tmp`, so the disposable PostgreSQL and the e2e scratch copy were rebuilt
   using the recipe in `HANDOFF.md`.
5. The `opencode` file at the repository root shows as modified. It was not touched in this phase.

## 7. Owner actions
- **Commit when you are happy.** Nothing from R3, R7 or R8 is committed (nor report 83 and the `.gitignore` change).
- Restart `npm run dev` after pulling, so the new files are picked up.
- Optional: add `npm run lint:colours` as its own CI step. You declined this before; the unit suite already runs the
  guard.

## 8. Next
**R8 part 2:** the shared list pattern, used first on Work and Insights, then on Services, Testimonials and Gallery.
After that, **R9 (Studio editors v2).**
