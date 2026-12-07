# Phase 7c: finish 7b, speed, Studio check, screenshots

Branch: `restructure/phase-7c-brand-finish` (from `restructure/phase-7b-brand-pages`). Not pushed, not deployed.

## Real images

**None were provided.** `frontend/tests/e2e/fixtures/brand-images/` holds the same eight neutral placeholders committed in 7b (portrait, project-1..3, gallery-1..4). All eight slots are still placeholders. Missing: all eight owner images. No resize was needed.

## Finished per page (7b "not done")

- **Topic and tag pages**: heading block in the Insights intro style (plain kicker, Montserrat h1, description), list rows.
- **Photo page**: title in Montserrat, meta line with commas, credit, album link, reading-width story.
- **Album page**: plain kicker with photo count, masonry grid.
- **Album photo count**: backend `photo_count` (published, due photos with a public ready image). Shown on gallery album cards and the album page.
- **Article author box**: owner's portrait and headline from the cached homepage read (no extra request per article).
- **Services related case studies**: small cover image per related project (backend `cover` on each related project).
- **Experience credentials**: year-issued filter (browser-side).
- **Article tables**: focusable, labelled scroll region (name from the caption, or "Table") with a focus ring; the table caption is left-aligned.

## Speed

- **Search**: the dialog code loads on the first click of the Search button (`next/dynamic`, client only). The button is server-rendered. The dialog mounts open, focuses its field and returns focus on close.
- **Analytics beacon**: sent when the browser is idle, via `sendBeacon` where available.
- **Server conversion**: no further client components were convertible without changing behaviour. The filters (Work, Insights, Gallery, credentials), the menu, and the article progress bar need client state.

### Lighthouse, mobile preset, production build, median of 3 runs

| Route | Perf | LCP (ms) | CLS | TBT (ms) | A11y | Best practices | SEO |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 75 | 944 | 0 | 1313 | 100 | 100 | 100 |
| `/insights/fixture-article` | 82 | 977 | 0 | 757 | 100 | 100 | 100 |
| `/work/fixture-project` | 80 | 933 | 0 | 883 | 100 | 100 | 100 |
| `/gallery` | 75 | 1574 | 0 | 1272 | 100 | 100 | 100 |

Targets (Performance ≥ 85, LCP < 2.5 s, CLS < 0.05, TBT < 600 ms): **none of the four routes meets all of them.** LCP and CLS pass everywhere, but TBT is 757–1313 ms and Performance is 75–82. The cause is unchanged from 7b: React DOM hydration and script evaluation under the mobile CPU throttle. The small changes above did not move TBT enough to matter. The gallery's LCP (1574 ms) comes from the masonry images, and one of its three runs had a CLS of 0.177, which the other two did not reproduce. Reaching the 600 ms TBT target needs a change to how much client JavaScript the public pages hydrate, which is a larger decision than this phase.

Image delivery was measured with unoptimised images (test build), as in 7b.

## Studio

- Screenshots of Dashboard, Profile, Insights editor, Gallery review grid, Work editor and Inbox panel at 1440×900 are in `assets/phase-7c/`.
- I checked the Dashboard and the Work editor by eye. Primary buttons, status text and the action bar render correctly with the tokens. No breakage found.
- axe on those six Studio pages (1440×900) found **zero** findings, at any impact.

## Full axe listing

`assets/phase-7c/axe-all.json`: every public route (18, at 1440×900 and 390×844) and the six Studio pages (1440×900), all impacts, WCAG 2.0/2.1 A and AA plus best-practice rules.

**Result: 0 findings at any impact on all 24 routes.** No moderate or minor issues remain to list. (A moderate `page-has-heading-one` finding on the Insights editor was a load-timing artefact; the scan now waits for network idle, and it no longer appears.)

## Screenshots

`report/70-current-state-audit/assets/phase-7c/`, 1440×900 and 390×844 full page unless noted:

- Public pages: home, about, work, case study, services, insights, article, topic, tag, gallery, photo, album, experience, initiatives, contact, privacy, search, not-found
- Extra: outage (1440×900), lightbox open (1440×900), article with contents visible (1440×900), mobile menu open (390×844)
- Studio (1440×900): dashboard, profile, insights editor, gallery review, work editor, inbox panel

Checked by eye: home at 390, the article with contents, the Studio dashboard and the Work editor. Fixes from that check: home sections take less vertical space on phones; table captions are aligned to their table.

## Self-critique: home page with the real images

Placeholders only. **Strength:** the hero hierarchy works at both sizes: name, gold-ruled statement, paragraph and three actions read in order.
**Weakness:** without a real portrait the hero shows a flat navy block with initials, and the Selected work section shows a grey "Screenshot withheld" box. The page looks unfinished until the owner's images are in place.
**Changed:** section spacing on phones was tightened (2.5rem, 4rem from 768px). I did not try to make the placeholders look better, because that would misrepresent the owner's images.

## Test counts

| Suite | Before 7c | End of 7c |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 226 | **228 OK** (the one failure in a 5b assertion was updated and its module re-run) |
| Backend `check` / `makemigrations --check` | clean | clean |
| Unit (vitest) | 120 | **120 pass** |
| E2E (Playwright, production build, fresh fixture) | 134 | **135 pass, 0 failed** (10 capture and report specs skipped by design) |
| Lint | 0 warnings | 0 warnings |
| Typecheck | clean | clean |
| `gen:api:check` | — | up to date |
| axe (all public routes and Studio pages) | 0 serious/critical | **0 findings, any impact** |

## Unsure items

1. **Speed targets missed** on all four routes (TBT 757–1313 ms; Performance 75–82). Cause: client hydration cost under the mobile throttle, not fixed in this phase.
2. **Placeholders, not owner images.** Every visual judgement in this phase is about placeholders.
3. **Gallery CLS** was 0.177 in one of three runs; not reproduced in the other two. Unexplained.
4. **Disposable database**: the earlier one was lost in a session restart. A new one was created on `127.0.0.1:55432` for the backend run. Nothing touched the remote database.
5. **axe**: the final listing runs on the same build as the screenshots. Earlier listings were on a previous build (before two CSS polish changes).
