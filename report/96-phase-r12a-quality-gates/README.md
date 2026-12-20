# 96 — Phase R12 part 1: quality gates (every theme in light and dark, a performance budget, visual comparison)

- **Date:** 20 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R12 part 1 of 2.
- **Plan:** roadmap row R12 ("Lighthouse/axe on every preset in light and dark, visual regression screenshots,
  performance budget, before/after report, owner sign-off") and its testing strategy ("axe on all public pages for each
  preset, light and dark"). Part 2 is the launch: real 404s, theme-coloured share images, the before/after report on
  your real content, a launch checklist and your sign-off.
- **Database:** no migration. No deploy, no commit.

---

## 1. What you get

**Every theme preset is now checked for accessibility in light and dark mode.** This found and fixed a real problem:
three of the four presets (Terracotta, Ocean, Forest) had text that was too faint in two places.
- **Dark mode:** breadcrumb links and the small coloured labels above page titles ("CASE STUDY", "EXPERIENCE") sat
  on a slightly tinted band at a contrast of 4.0:1. The minimum is 4.5:1.
- **Light mode:** the "Screenshot withheld" note on home-page work cards was grey text on the divider-line colour
  (4.3–4.45:1).

Your current look (Original) was not affected and doesn't change.

**The fix is in the theme engine, so it also covers custom colours.**
- The engine now also guarantees readable links and secondary text on tinted bands, and adjusts the colours (same
  hue, slightly lighter or darker) when needed. For example, the Terracotta dark link goes from `#DA6C4D` to
  `#DF7D61`.
- Appearance's contrast report shows the two new checks: "Links and labels on tinted bands" and "Secondary text on
  tinted bands".
- The home-page placeholder now uses the tinted-band colour instead of the divider colour.

**After the fix:** 168 scans (4 presets × light and dark × 21 public pages) with **no axe findings at all**, not even
minor ones.

**A performance budget now protects page weight.** The e2e suite fails if a first visit to a key page downloads more
JavaScript, CSS, fonts or images than allowed, or makes too many requests. The limits are about 15 % above today's
sizes, so a heavy new library or an unoptimised image is caught before it ships.

**Visual comparison screenshots.** Six key pages and the Studio dashboard, at desktop and phone size, are saved as
reference images. Run on request, the test fails if more than 1 % of a page's pixels change, and saves the expected,
actual and difference images.

**Lighthouse was run again.** Accessibility, best practices and SEO score 100 on every page. Performance does not meet
the target on a slow phone (§3, §6.1). That is a decision for you, explained below.

## 2. What was built

| Area | Files |
|---|---|
| Theme engine | `backend/core/theme.py`: `readable()` (a colour adjusted to reach 4.5:1 on several backgrounds); links and secondary text now also meet 4.5:1 on `surface_muted`, in light and dark; two new rows in `CONTRAST_RULES`. The Original preset keeps its exact launch values, which already pass. |
| Presets for the tests | `backend/core/management/commands/export_theme_presets.py` (new): prints every preset with the tokens the engine builds. Its output is `frontend/tests/e2e/theme-presets.json`, which the e2e fixture now reads. Before, the fixture had hand-copied tokens for two presets only. |
| Backend checks | `backend/tests/test_quality_r12.py` (new, 3): the fixture file matches the engine (regenerate with the command above); every preset passes every rule in light and dark; six bright or pale custom accents stay readable on tinted bands. |
| Theme matrix (e2e) | `frontend/tests/e2e/specs/quality-matrix-r12.spec.ts` (new): publishes each preset through the Studio API (which refreshes the public cache, like Appearance does), switches all optional sections on, then runs axe in light and dark. It first checks that each page really uses that preset's colours. A normal run scans 6 key pages per preset and mode (48 scans). `QUALITY_MATRIX=full` scans all 21 public pages (168 scans); `QUALITY_REPORT=<dir>` writes every finding to `axe-matrix.json`. |
| Performance budget (e2e) | `frontend/tests/e2e/specs/performance-budget-r12.spec.ts` (new): a first visit, with an empty cache, at phone size, to `/`, a case study, an article, `/experience`, `/contact` and `/gallery`, plus a cold load of the Studio dashboard. Playwright counts the compressed bytes of every response, cross-origin images included. `BUDGET_MEASURE=1` prints the sizes without failing. |
| Visual comparison (e2e) | `frontend/tests/e2e/specs/visual-r12.spec.ts` (new) and 14 reference images in `visual-r12.spec.ts-snapshots/` (736 KB). The owner's local time and the Studio's changing times are masked. Runs only with `VISUAL=1`. |
| Lighthouse | `frontend/tests/e2e/lighthouse.mjs`: new `--out <dir>` option |
| Style | `frontend/app/globals.css`: `.home-work-image` uses `--color-surface-muted` |

## 3. Results

### 3.1 Accessibility, every preset (axe, WCAG 2.1 A and AA)
| | Before the fix | After |
|---|---|---|
| Original, light and dark | 0 | 0 |
| Terracotta, Ocean, Forest, light | 1 serious (home placeholder) | 0 |
| Terracotta, Ocean, Forest, dark | 4–5 serious (breadcrumbs and labels) | 0 |
| Full matrix (168 scans) | | **0 findings of any impact** (`assets/axe-matrix.json`) |

### 3.2 Page weight (first visit, compressed, phone size)
| Page | JS | CSS | Fonts | Images | Requests | Budget |
|---|---|---|---|---|---|---|
| `/` | 256 KB | 36 KB | 105 KB | 0 | 47 | 300 / 42 / 120 / 100 KB, 62 requests |
| Case study | 256 KB | 36 KB | 105 KB | 43 KB | 51 | same |
| Article | 257 KB | 36 KB | 105 KB | 0 | 53 | same |
| `/experience`, `/contact` | 256 KB | 36 KB | 105 KB | 0 | 47 | same |
| `/gallery` | 262 KB | 36 KB | 105 KB | 13 KB | 52 | same |
| Studio dashboard | 407 KB | 36 KB | 105 KB | 0 | 88 | 470 / 42 / 120 / 50 KB, 102 requests |

Images are the fixture's small test images. Your real photos go through Cloudinary's resizing and are not measured
here (part 2 measures your real pages). The rich-text editor (146 KB) is correctly kept out of public pages.

### 3.3 Lighthouse (mobile preset, production build, fixture backend)
Simulated throttling (Lighthouse's default), median of 3 (`assets/lighthouse-simulated.json`):

| Page | Perf | A11y | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 74 | 100 | 100 | 100 | 1.16 s | 0 | 1436 ms |
| Case study | 65 | 100 | 100 | 100 | 4.39 s | 0 | 1049 ms |
| Article | 72 | 100 | 100 | 100 | 1.18 s | 0 | 1987 ms |
| `/experience` | 73 | 100 | 100 | 100 | 1.16 s | 0 | 1756 ms |
| `/contact` | 79 | 100 | 100 | 100 | 1.10 s | 0 | 918 ms |
| `/gallery` | 73 | 100 | 100 | 100 | 1.14 s | 0 | 1711 ms |

Phase 7c (before the redesign) measured Perf 75–82 and TBT 757–1313 ms on four of these pages.

**What the numbers mean** (checked with three other measurements):
- **The case study's 4.4 s LCP is a simulation artefact.**
  - With real ("DevTools") throttling, the case study's LCP is 2.2 s, the article's 2.0 s and the home page's 2.8 s.
  - In the browser itself (4× slower CPU, real network) the case study's largest paint is 0.74 s, and it's text.
- **Blocking time (TBT) is real, and too high on a slow phone.**
  - It is 1.6–2.5 s with real throttling; the target is under 600 ms.
  - It is React and Next.js starting up the page in the browser ("hydration"): about 115 KB of the 256 KB is the
    framework itself.
  - The public site is already mostly server-rendered (17 of 40 public components run in the browser, all small),
    and search loads only on first click.
  - Phase 7c reached the same conclusion; the redesign's interactive parts (menus, dialogs, theme toggle,
    lightbox) added to it.
- **Lighthouse varies a lot here.** The same page measured TBT from 314 to 2006 ms across runs on this laptop. That's
  why the enforced budget counts bytes, not Lighthouse scores.

### 3.4 Test suites
| Check | Result |
|---|---|
| Backend | **363 OK** (360 before; +3 in `tests/test_quality_r12.py`). The existing theme tests still pass. `makemigrations --check`: no changes. |
| Frontend unit (Vitest) | **358 passed** (unchanged). The setup-wizard walk-through now has a 30 s timeout: it hit the 5 s default once while the whole suite ran in parallel. |
| Playwright e2e | New: the theme matrix (4 tests, 48 scans), the budget (7 tests), visual comparison (14 tests, on request). **Full suite: 266 passed, 0 failed, 24 skipped** in 11.2 minutes. The skips are the usual 10 plus the 14 visual comparisons. Separately: the full matrix (168 scans) passed, and the 14 visual comparisons passed after creating their references. |
| `tsc`, `eslint`, `lint:colours`, `gen:api:check` | clean |

### 3.5 Screenshots (`assets/`)
- `01-terracotta-dark-case-study.png`: Terracotta in dark mode, with the breadcrumbs and the "PLATFORM" label that
  failed before, now readable.
- `02-forest-dark-experience-phone.png`: Forest in dark mode on a phone.
- The Appearance contrast table isn't shown: the e2e fixture fakes that table with two rows. With the real backend it
  lists every rule from `CONTRAST_RULES`, including the two new ones (checked in the code and the backend tests).

## 4. Decisions
- **Fix contrast in the engine, not page by page.** Every owner's custom colours get the same guarantee, and the
  Studio's contrast report explains it.
- **Original keeps its exact launch colours.** It already passes the new rules, so your site doesn't change.
- **Byte budgets fail the build; Lighthouse scores don't.** Bytes are the same every run; Lighthouse scores here swung
  by a factor of six. Lighthouse stays a report.
- **The full theme matrix and the visual comparison run on request.**
  - The 48-scan sample runs every time (about 1.5 minutes).
  - The full 168 scans add about 4 minutes.
  - Reference screenshots depend on the machine's font rendering, so they belong to the machine that made them
    (this laptop, Linux Chromium) and are not part of CI.
- **The fixture's presets come from the real engine.** A test fails if they drift, so the browser checks can't pass
  on made-up colours.

## 5. How to run the checks
From `frontend/`, after `npm run build:e2e`:
- the whole suite, including the 48-scan sample and the budget: `CI=1 npx playwright test`;
- the full matrix with a findings file: `QUALITY_MATRIX=full QUALITY_REPORT=/tmp/q CI=1 npx playwright test quality-matrix-r12`;
- page sizes without failing: `BUDGET_MEASURE=1 CI=1 npx playwright test performance-budget-r12`;
- visual comparison: `VISUAL=1 CI=1 npx playwright test visual-r12`. After an intended design change, add
  `--update-snapshots`, look at the new images, then commit them;
- Lighthouse: start the fixture servers, then `node tests/e2e/lighthouse.mjs --out <dir> / /work/fixture-project`;
- after changing a theme preset: `python manage.py export_theme_presets > ../frontend/tests/e2e/theme-presets.json`.

## 6. Warnings
1. **Speed on slow phones misses the target** (TBT 1.6–2.5 s against 600 ms; Performance 65–79 against 85). It is
   the cost of starting React on a throttled phone, not a bug, and there is no quick fix left. The options are for
   you (part 2 can include whichever you choose):
   - **a) Measure first (recommended).** After deploying, look at real visitors' data (Vercel Speed Insights or
     Chrome's field data) for a few weeks. Real phones are often faster than Lighthouse's 4× slowdown, and the site
     is light (no layout shift, fast first paint).
   - **b) Trim what starts in the browser.** Load the mobile menu, lightbox, carousel and theme toggle only when
     first used, and check each removal with the budget. This could save some hundreds of milliseconds, but not
     reach 600 ms.
   - **c) A larger rework** of the public pages towards fewer interactive parts. It's a sizeable project, and only
     worth it if (a) shows real visitors suffer.
2. **Your theme may shift very slightly if you use custom colours.** Tokens are built when the page is read. If your
   saved theme is custom (not exactly a preset), link and grey-text colours may move a little lighter or darker where
   they were below 4.5:1 on tinted bands. Original is unchanged.
3. **The reference screenshots belong to this laptop.** On another computer, or after a font or browser update,
   regenerate them before trusting a difference.
4. **The image budget uses the fixture's test images.** Real photos are checked in part 2 against your real pages.
5. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- Nothing is required.
- **Speed (§6.1): you chose "measure first"** (20 Dec 2026). After deploying, watch real visitors' speed data for a
  few weeks before deciding on any trimming.
- Commit when you are happy.

## 8. Next: R12 part 2 (launch)
- **Real 404s** for switched-off pages and unknown articles or case studies (now "soft 404s": the right page with
  status 200 and `noindex`; report 79 §4).
- **Share images in your theme colours** (report 74 §6).
- **The before/after report on your real content.** This needs the live site, or a local build reading your
  production data read-only. I'll ask before touching anything real.
- **A launch checklist:** migrations 0042–0049, environment settings, what to check after deploying. Then your
  sign-off.
