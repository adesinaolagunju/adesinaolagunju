# 84 — Phase R3: Design system (shared components, tokens, dark mode, reduced motion, colour guard)

- **Date:** 18–19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6: the colour guard is not yet a CI step, by owner choice; two known follow-ups)
- **Plan:** `report/72-ui-ux-redesign-proposal/07-design-system-and-components.md`; roadmap row R3; owner decisions 2 (dark mode,
  light by default, every preset readable in both modes) and 6 (Radix with shadcn-style components, theme tokens only)
- **Database:** no migration. The theme engine gained three derived colours, which are calculated when the theme is read.
  Nothing is stored. No deploy, no commit.

---

## 1. What you get

### Your site looks the same in light mode
With the Original preset, **every public page is pixel-identical in light mode**. 14 pages at desktop and mobile, 28
captures, 0 changed pixels. The 14 pages are home, about, work, case study, services, insights, article, gallery,
photo, experience, initiatives, contact, privacy and search.

In dark mode, the only change is a **bug fix**: code blocks in articles were light grey text on a light background
(unreadable). They now use the dark card colour (`assets/before|after/article-desktop-dark.png`, diff in
`assets/diff/`). All other dark captures are unchanged.

### Things that work better now
| Where | Before | Now |
|---|---|---|
| **Search** (button or Ctrl/⌘K) | A small dialog with a field and a list of links | A **search palette**. "Go to" lists your menu pages straight away. Typing shows suggestions with their type (Writing, Portfolio…) and "Search for …" opens the full results. ↑ ↓ Enter work, Esc closes. |
| **Gallery viewer** | A hand-written `<dialog>` that stayed in the page while closed | The shared **Lightbox**: "2 of 5" counter, Previous/Next, ← → Home End keys, swipe. Focus starts on Close and returns to the photo you opened. Nothing is in the page until a photo is opened. Tall photos fit between the bar and the caption. |
| **Certificate viewer** (Experience) | Hand-written `<dialog>` | The shared dialog, named by the certificate's title, with the issuer as its description |
| **Mobile menu** | A hand-written focus trap | The shared sheet (Radix): focus moves to the first link and stays inside, the page behind is hidden from screen readers and does not scroll, Escape or "Close menu" closes it, and focus returns to Menu |
| **Light/dark button** | A `title` attribute | The shared icon button, with a tooltip on hover and keyboard focus. Same look. |
| **Dialogs, tooltips, the lightbox** | — | They now carry your **published theme and dark mode** (they render inside the themed part of the page, §4) |

### Studio ▸ Appearance ▸ "See every component in your published theme" (new page `/admin/design-system`)
Every building block in **your** theme, with a **Light / Dark** switch: buttons (8 styles, 3 sizes, loading, a link
styled as a button), icon buttons, badges and removable chips, cards, form fields (hint, error, counter, "(required)",
select, checkbox, switch), dialog, side sheet, command palette, lightbox, tabs, messages (info, success, warning,
error), empty state, loading placeholders, device frames (browser, tablet, phone), carousel, and article text. Try them
there; nothing is saved. Screenshots: `assets/after/sample-studio-components-light.png`, `…-dark.png`.

## 2. What was built

| Area | Files |
|---|---|
| **Status colours in the theme engine.** `danger`, `success` and `warning` are theme tokens now. They are derived for every preset and every custom theme, and each is shifted until it reaches 4.5:1 on the page and on cards, in light **and** dark. Each mode's readability check has 3 new rows. Original keeps the launch values (#A12D2D, #11663D, #8A5D10). | `backend/core/theme.py`; `frontend/lib/theme-tokens.ts`; `lib/schema.generated.ts` (regenerated); fixture tokens in `tests/e2e/fixture-backend.mjs` |
| **Token layer.** Every raw colour moved into one marked block at the top of the stylesheet (`/* tokens:start */ … /* tokens:end */`). New tokens are all built from the theme roles: `--color-code-bg` (light paper, dark card colour), `--color-scrim*` (overlays tinted with the hero colour), soft status backgrounds, corners (`--radius-control/card/panel/pill`), shadows, motion (`--ease-ui`, `--dur-fast/base/slow`, ~0 for reduced motion), a fluid type scale (`--step--1 … --step-5`) and widths. The names avoid Tailwind's own, so utilities keep their meaning. | `frontend/app/globals.css` |
| **Theme roles as Tailwind colours.** `bg-surface`, `text-muted`, `text-heading`, `border-line`, `text-danger` … follow the published theme and dark mode. | `globals.css` (`@theme inline`) |
| **Component library** on Radix primitives (`radix-ui` 1.9) and `cmdk` 1.1, styled only with tokens, in `@layer components` so utilities still apply (the report-81 gotcha) | `frontend/components/ui/`: `button`, `icon-button` (**`label` required by the type**), `tooltip`, `badge` (Badge, Chip), `card`, `field` (Field, Input, TextArea, Select, Checkbox, Switch), `dialog` (Dialog, DialogContent, SheetContent), `tabs`, `feedback` (Skeleton, Callout, EmptyState), `layout` (Container, Section), `device-frame`, `lightbox`, `carousel`, `command-palette`, `motion` (useReducedMotion, useReveal, scrollBehaviour), `portal` (ThemeRoot), `return-focus`, `ui.css`, `index.ts` |
| **Shared reading style** `.ui-prose`, the exact article rules, for any rich text | `globals.css` (every `.article-prose` rule also matches `.ui-prose`) |
| **Adopted on the site** (behaviour, not looks) | `components/public/search-dialog.tsx`, `search-launcher.tsx`, `shell.tsx` (menu pages for the palette), `gallery-grid.tsx`, `certificate-gallery.tsx`, `navigation.tsx`, `theme-toggle.tsx`, `app/(public)/layout.tsx` (ThemeRoot) |
| **Unused CSS removed** | The old gallery dialog (2 generations), certificate dialog and search dialog rules |
| **Studio preview page** | `app/(admin)/admin/(studio)/design-system/page.tsx`, `components/admin/design-system/design-system-page.tsx`, a link on Appearance |
| **Colour guard** `npm run lint:colours`: fails on a raw hex colour outside the token block (8 files are allowed, each with a written reason: the Original preset values, generated types, share images and icons rendered to PNG, the manifest; and two lines marked `colour-lint-allow:` with a reason). It also fails on Tailwind palette colours (`text-red-700`, `bg-white` …) in `components/public`, `components/ui` and `app/(public)`. The Studio's 67 such classes in 28 files are reported as a notice, to be converted in R8. | `frontend/scripts/check-colours.mjs`, `package.json` |
| New packages | `radix-ui` 1.9.1, `cmdk` 1.1.1 (both MIT; no install scripts) |

**Accessibility built in:**
- Every overlay traps focus, closes on Escape, returns focus to whatever opened it (including dialogs opened from code;
  Radix alone only does this for its own trigger, see `return-focus.ts`) and makes the page behind inert.
- Icon-only buttons cannot be written without a name.
- Field errors are announced and linked with `aria-describedby`; "(required)" is written in words.
- The carousel never moves by itself and has labelled buttons and slides numbered "2 of 6".
- Targets are at least 44 px (small Studio variants: 36 px).
- Motion collapses for reduced motion.

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18.7 on `127.0.0.1:55432`) | **313 tests OK** (309 before; +4) |
| `makemigrations --check` | No changes |
| `gen:api:check` | Up to date after regenerating (3 lines: the new theme tokens) |
| Frontend `tsc --noEmit`, `npm run lint` | Pass, 0 warnings |
| `npm run lint:colours` | Pass ("every colour comes from a theme token") |
| Frontend unit (Vitest) | **277 passed** (257 before; +20) |
| Playwright e2e (production build of the final code, fixture backend, run from a scratch copy) | **199 passed, 0 failed, 12 skipped** (183 before; +16 new). The 2 extra skips are the scratch-only capture spec. |
| Pixel comparison, before (`git archive HEAD`) vs after, 56 full-page captures (14 pages × desktop/mobile × light/dark) | **54 unchanged (0 pixels)**. 2 changed, both the dark-mode code-block fix on the article. |

New tests:
- `backend/tests/test_theme_status_colours.py`:
  - every preset's status colours reach 4.5:1 on the page and cards in both modes;
  - they are in the readability report;
  - custom backgrounds shift them;
  - Original dark reuses its brand green and gold.
- `frontend/tests/unit/ui/components.test.tsx` (16), one or more tests for each component:
  - Button busy state and `asChild`; IconButton name; chips; card link;
  - Field `aria-describedby` order and "(required)"; select and switch names;
  - Dialog name, description, Escape and focus return, and rendering inside the themed wrapper;
  - Tabs arrow keys; live callouts only; Section label; device frame;
  - Lightbox: closed means nothing in the page; focus on Close; Next, arrows, wrap, Home; focus return;
  - Carousel roles; CommandPalette filter and Enter navigation.
- `frontend/tests/unit/ui/check-colours.test.ts` (4): hex outside tokens fails, anchors are ignored, allow comments
  work, the palette is strict on the public site and a notice in the Studio, and the project passes.
- `frontend/tests/e2e/specs/design-system-r3.spec.ts` (16):
  - axe in **dark mode** on 12 public pages, plus the open lightbox and search palette in dark;
  - the search palette's pages, suggestions and Enter to full results;
  - the certificate viewer's focus return;
  - the Studio components page: axe in light and dark, dialog, lightbox keys, keyboard tooltip.
- Updated:
  - `tests/unit/navigation.test.tsx`: focus returns one tick later with Radix.
  - `tests/unit/brand/contrast.test.ts`: also reads `ui.css`; code background from the token; new gold-on-primary selectors.
  - `tests/e2e/specs/insights-work-gallery.spec.ts`: the lightbox is looked up by role; it checks that focus goes to
    Close and returns to the photo.
  - `tests/e2e/specs/search-and-publication-freshness.spec.ts`: text checks scoped to `<main>` (§4).
  - `backend/tests/test_theme_and_social_platforms.py`: launch values include the status colours.

## 4. Findings and decisions

1. **Overlays and the theme.** Radix renders dialogs into `<body>`, outside the `.site-theme` wrapper that carries the
   published theme. Unchanged, every dialog would have used the Original light colours even in dark mode. Fixed with
   `ThemeRoot`, which is the public wrapper and the container for overlays opened inside it. The Studio keeps its own
   colours.
2. **Focus return after code-opened dialogs.** Radix returns focus only to its own `Dialog.Trigger`. Our viewers open
   from a photo tile or a "View certificate" link, so focus would have fallen to the page top. The new `useReturnFocus`
   remembers the opener. Covered by unit and e2e tests.
3. **Search freshness test.** After R3 it failed every time, 3 out of 3 (the baseline build passed): the text matched two
   elements. The second is a short-lived hidden copy outside `<main>`. While a streamed page is revealed, React briefly
   keeps the streamed results in a hidden `<div>`, and the new client wrapper changed the timing. Visitors never see
   it. The test now looks inside `<main>`, which is what a visitor sees. Repeated polling found only one copy, so
   nothing user-facing changed.
4. **Tooltips** open on hover and on real keyboard focus (Tab). A focus set by script does not open them; the e2e test
   uses Tab.
5. **Kept as it was, deliberately:**
   - the "More ▾" menu stays a disclosure of links (a Radix menu would turn links into menu items);
   - the contact form, cards and section layouts keep their current markup. Adopting the new cards and sections
     changes how pages look, which is R7's job.
   - Studio dialogs and forms move in R8/R9.
6. **Invalid form fields** use the theme's danger colour for their border (#A12D2D instead of #B42318 in Original, a
   change of a few shades, seen only on invalid fields). The Studio's alert colours stay fixed until R8.
7. **Gold links in the lightbox** keep the launch rule: highlight on the hero colour, which the theme engine checks at
   3:1. The links are also underlined.

## 5. Screenshots (`assets/`)
- `before/` and `after/`: `home-desktop-light`, `home-mobile-light`, `gallery-desktop-light`, `home-desktop-dark`
  (identical), `article-desktop-dark`, `article-mobile-dark` (the code-block fix); `diff/` marks the changed pixels in
  magenta.
- Sample content from the e2e fixture (prefix `sample-`):
  - the search palette, lightbox, article and mobile menu, light and dark;
  - the Studio components page, light and dark;
  - a Studio dialog and the command palette, in dark.
- Not captured from your real site: your dev servers were not running on this machine (8001/3005 closed), and I did
  not start them.

## 6. Warnings

1. **The colour guard is not in CI yet.** The step for `.github/workflows/ci.yml` was proposed and you declined it in
   this session. It runs locally with `npm run lint:colours` and in the unit suite (`check-colours.test.ts`, "passes on
   the project as it is"), so CI already fails on a raw colour through the unit tests. A dedicated CI step is optional.
2. **Share images** (Open Graph, icons) still use fixed brand colours. They are allow-listed in the guard with that
   reason (open item from report 74).
3. **This machine:** PostgreSQL is not installed system-wide. The backend tests used PostgreSQL 18.7 binaries
   extracted (`apt-get download`, no root) into `/tmp/opencode`, which a reboot clears. Playwright's Chromium was
   installed to `~/.cache/ms-playwright`.
4. **Not verified in your real Studio or site** (not signed in, dev servers not running). Open **Studio ▸ Appearance ▸
   See every component…** once, and try search, the gallery viewer and the mobile menu on your site.
5. `npm audit` advisories in existing dependencies are unchanged.

## 7. Owner actions
- Decide whether to add `npm run lint:colours` as its own CI step (§6.1).
- Commit when you are happy (nothing was committed). Report 83 and the `.gitignore` change from the previous session
  are still uncommitted too.
- Restart `npm run dev` to load the new packages (`radix-ui`, `cmdk`), after `npm install` if `node_modules` was not
  shared.

## 8. Next
R7 (page redesigns) and R8 (Studio shell v2) can both start now. They build on `components/ui`: cards, sections,
device frames and carousels for the pages; the command palette, sheets and tokens for the Studio, which also clears
the 67 palette classes the guard lists.
