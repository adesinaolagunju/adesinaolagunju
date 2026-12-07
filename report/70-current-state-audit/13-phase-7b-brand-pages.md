# Phase 7b: brand design for the remaining pages, image delivery, audits

Branch: `restructure/phase-7b-brand-pages` (from `restructure/phase-7a-brand-foundation`). Not pushed, not deployed.

Status: **partly complete.** The step 0 fixes, the image loader, the axe audit and most page redesigns are done. The Lighthouse performance target is missed on three of four audited routes. Screenshots for 7b were not captured, and the Studio screenshots and Studio fixes were not done. Details below.

## Step 0: fixes from 7a

| Item | Result |
| --- | --- |
| Brand images | `frontend/tests/e2e/fixtures/brand-images/` was not present (the owner had added nothing), so **all eight slots are neutral solid-colour placeholders** (portrait, project-1..3, gallery-1..4), generated with Pillow. No people, no stock images. The folder README lists them as missing originals. |
| Image serving | An isolated HTTPS image host (`tests/e2e/image-host.mjs`) answers Cloudinary-shaped URLs. Chromium maps `res.cloudinary.com` to it (`--host-resolver-rules`). The certificate is generated locally into `tests/e2e/.tls` (git-ignored). Test builds use `E2E_UNOPTIMIZED_IMAGES=1`, so the browser loads the images directly. The server-side optimiser cannot use the host rule, so optimised delivery is **not** measured here. |
| Publish times in the fixture | Every public fixture route applies `publish_at <= now`. A scheduled item is not public until due. |
| Footer year | A cached server component (`"use cache"`, one day), present in the prerendered HTML. The client-only year component is removed. |
| About timeline | Vertical sequence with the year in a left column. |
| About philosophy | Definition list (mission, vision, philosophy, values) with plain labels; no uppercase kickers. |
| Home journey excerpt | `story_excerpt` added to the homepage payload: the first published story chapter, cut at a sentence end near 400 characters. Backend tests: 2 new. |

## Step 1: image delivery

- `lib/cloudinary-loader.ts` is wired through `images.loaderFile`. Cloudinary URLs get `f_auto,q_auto` (or the requested quality), `w_<width>` and `c_limit`. Non-Cloudinary URLs are returned unchanged. The output is always on `res.cloudinary.com`, and URLs that already carry a transformation are left alone. Unit tests: 6 (widths, quality clamping, pass-through, transformed URLs, host guarantee).
- `sizes` added to the public images that lacked it (case study cover, portfolio cards, album cover, article card and hero, insight card, career, certificate thumbnails, gallery cover). The article hero keeps `priority`. Professional and identity images already had `sizes`.
- Only the LCP image of each page has `priority`.

## Step 2: pages

| Page | What changed | Not done |
| --- | --- | --- |
| Work list | Alternating rows (image 7 columns, text 5), work-type badge, summary, technologies. Filters are quiet underlined text toggles. | — |
| Case study | Full-width cover; a definition list of facts (role, work type, dates, technologies, links) beside the outcomes and evidence; closing line "Need something similar? Let's talk." with the primary button; no uppercase kickers. | Image captions for gallery items were not restyled beyond the existing gallery. |
| Services | Wide blocks (Montserrat name, summary, plain deliverables, technologies, related case studies, primary "Discuss your project"). "How I work" is a numbered sequence. No cards. | Related case studies as **small image links** were not done: the public service payload has no related-project images. |
| Insights list | Editorial rows: Playfair title, excerpt, "12 March 2026, 8 min read", topic link. Topic and tag filters are text toggles; search kept. | — |
| Topic and tag pages | Use the same list rows. | Topic and tag headings and descriptions were not re-laid out. |
| Article | Kicker and byline restyled; reading column 68ch; Playfair title and pull quotes; Montserrat h2/h3; Inter 1.125rem/1.7; code on a token background with navy and green accents (contrast checked: green 4.52:1, ink 12.6:1); native Share only where `navigator.share` exists; sticky table of contents from 1200px; reading progress bar hidden from screen readers and without motion under reduced motion. Existing: copy link, references, related articles. | **Author box has no portrait**: the article payload has no portrait. Table wrapper is a scroll container but has no keyboard focus or caption. |
| Gallery | Masonry with CSS columns (3, 2, 1); full-bleed images; album cards in a grid with cover and title; lightbox on a 95% navy overlay with date, location and album of the open photo; arrows, swipe, Escape, focus return kept. | **Album photo count** is not in the payload, so it is not shown. Photo page (`/gallery/[slug]`) and album page were not restyled beyond the shared classes. |
| Experience | Jobs and education as a timeline with the dates in a left column (stacked on phones); "Current" as text; skill groups as plain lists. Credential gallery (thumbnails, issuer and skill filters, Verify only when verified) kept. | **Year filter** on credentials not added (the brief asked for issuer and year). |
| Initiatives | Stage badges distinguished by text and border style (solid, dashed, dotted), not colour alone. | — |
| Privacy | Reading layout: plain headings, sections with rules, 68ch column. | — |
| Search | Results and dialog in the system type and corners. | Search page layout otherwise unchanged. |

## Step 3: audits

### axe (WCAG 2.0/2.1 A and AA; serious and critical fail the test)

`tests/e2e/specs/accessibility.spec.ts`: 17 routes at 1440×900 and 390×844, plus the not-found state and the outage state at both sizes.

**Result: 38 of 38 passed. 0 serious or critical violations on every route and state.** Moderate and minor issues are not recorded in this report (the test does not fail on them; the owner should run a full axe scan to list them).

Routes: `/`, `/about`, `/work`, `/work/fixture-project`, `/services`, `/insights`, `/insights/fixture-article`, `/topics/essays`, `/tags/fixture`, `/gallery`, `/gallery/fixture-photograph`, `/gallery/albums/fixture-album`, `/experience`, `/initiatives`, `/contact`, `/privacy`, `/search?q=test`, plus not-found and outage.

### Lighthouse (mobile preset, production build, `next start`, fixture and image host up)

`tests/e2e/lighthouse.mjs`. Chromium is the Playwright binary; `res.cloudinary.com` is mapped to the image host; the image host's certificate is accepted (test host only).

| Route | Perf | A11y | Best practices | SEO | LCP (ms) | CLS | TBT (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` (run 1) | 73 | 100 | 100 | 100 | 1120 | 0 | 1810 |
| `/` (run 2, diagnostic run) | 86 | 100 | 100 | 100 | not recorded | 0 | not recorded |
| `/` (run 3) | 81 | 100 | 100 | 100 | 939 | 0 | 797 |
| `/` (run 4) | 87 | 100 | 100 | 100 | 920 | 0 | 497 |
| `/` (run 5) | 87 | 100 | 100 | 100 | 920 | 0 | 519 |
| `/insights/fixture-article` | 92 | 100 | 100 | 100 | 926 | 0 | 354 |
| `/work/fixture-project` | 85 | 100 | 100 | 100 | 965 | 0 | 587 |
| `/gallery` | 89 | 100 | 100 | 100 | 1539 | 0 | 442 |

Targets:
- Accessibility 100: met on all routes.
- Best practices ≥ 95: met (100).
- Performance ≥ 90: **missed** on `/` (median of five runs about 85), `/work/[slug]` (85) and `/gallery` (89). The article passes (92).
- CLS < 0.05: met (0) on every route.
- SEO: recorded, not optimised (Phase 8).

Evidence for the performance miss: on the home page, script evaluation is the largest main-thread cost (about 1.2 s under the mobile CPU throttle). The largest chunk (about 234 KB raw) is the React DOM runtime, which every page hydrates. The shell's client components (navigation, search, analytics beacon) are small. Removing them would not reach 90, and the runtime cannot be removed without removing client rendering. I did not make further changes, because the remaining gap is the framework's baseline. A target of 90 on these routes would need either a lighter client runtime or fewer hydrated routes, which is a larger decision than this phase.

### Public client components (shipped to public pages)

- `Navigation`: desktop links and the mobile Menu dialog (needed for the menu).
- `SearchDialog`: header search trigger and dialog (on every page).
- `AnalyticsBeacon`: one aggregate page-view request per navigation (feature, kept).
- `ReadingProgress`, `CopyLink`: article only (progress bar, copy and share buttons).
- `InsightsBrowser`: Insights list filters, topic and tag pages.
- `PortfolioGrid`: Work list filters.
- `GalleryGrid`, `GalleryBrowser`: gallery grid and lightbox, gallery filters.
- `CertificateGallery`: Experience credentials (filters, dialog).
- `ContactForm`: contact page.
- `AboutContents`: About contents list (section in view).
- `ConsentVideo`, `PrintButton`: pages that use them (unchanged).

Nothing was removed in this phase. `Tabs` and the other design-system client helpers are not on public pages.

### Build route table

All public routes are prerendered (○) or partly prerendered (◐) in the current build: `/`, `/about`, `/contact`, `/experience`, `/gallery`, `/gallery/[slug]` (◐), `/gallery/albums/[slug]` (◐), `/initiatives`, `/insights`, `/insights/[slug]` (◐), `/privacy`, `/search` (◐), `/services`, `/tags/[slug]` (◐), `/topics/[slug]` (◐), `/work`, `/work/[slug]` (◐), and the feeds and llms files. The only dynamic (ƒ) public routes are `/robots.txt` and `/sitemaps/[name]`, which this phase did not touch. I did not keep the 7a route table, so I cannot diff it; the claim is about this build only.

## Test counts

| Suite | Before 7b | End of 7b |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 224 OK | **226 OK** |
| Backend `check` / `makemigrations --check` | clean | clean (checked earlier in the phase) |
| Unit (vitest) | 110 | **120 pass** (21 files; includes the loader, contrast and homepage tests) |
| E2E (Playwright, production build, fresh fixture) | 106 | **134 pass, 0 failed** (4 capture specs skipped by design; one spec was corrected after the full run) |
| Lint | 0 warnings | 0 warnings |
| Typecheck | clean | clean |

## Screenshots

**Not captured in this phase.** The brief asked for screenshots of every page at two sizes, the lightbox open, the article with the table of contents, the mobile menu open, and the home page again with the real images. Those were not done. The 7a screenshots remain in `assets/phase-7a/`. The owner should note that the home-page screenshots from 7a still show the placeholders.

## Self-critique of the home page

The home page is still placeholder-driven: the hero portrait is an initials block, and the work section uses grey boxes. The layout holds up at both sizes and the axe result is clean. Without real images the page looks like a layout test rather than a finished brand page. I did not add more fixture art to make it look better, because that would misrepresent what the owner's real images will do.

## Unsure items

1. **Performance target.** Missed on home, work and gallery (median about 85–89). The cause is the React runtime's hydration cost under mobile throttling. A fix needs a larger decision about the client runtime, not a page tweak.
2. **Optimised image delivery was not measured.** The test builds serve images unoptimised, because the optimiser cannot reach the test image host. The loader is unit-tested; real delivery should be checked in a deployed build with real Cloudinary images.
3. **Placeholders only.** All eight brand image slots are placeholders, so no visual or LCP judgement about real images has been made.
4. **Not done:** topic and tag headings, the photo and album pages (beyond the shared classes), the author box portrait, the credential year filter, the album photo count, related-case-study images on services, table keyboard access in articles, and the Studio screenshots and fixes.
5. **Moderate and minor axe issues** were not listed (the test fails on serious and critical only).
6. **Form-control borders** keep the 7a darker boundary colour.
7. **Route table** is for this build only; the 7a table was not kept for comparison.

## Commits

- `f067506 step 0: publish times in the fixture; cached footer year`
- `6737a71 step 1: Cloudinary image loader (with unit tests)`
- `d6003d9 step 1: sizes on public images that lacked them`
- `1f0020f step 0: brand image placeholders; isolated image host`
- `679057d step 0: story excerpt on the homepage payload (backend, tests)`
- `7d511e2 step 0: Home journey uses the story excerpt`
- `dc4af6d About: timeline and definition list`
- `5240fd2 Work list and case study`
- `c6e0122 Work styles`
- `985c00f Services`
- `0553be2 Insights list and article`
- `10083b5 Gallery masonry, album cards, lightbox`
- `2e9c3ce Experience timeline and skills`
- `588dd3a Initiatives badges, Privacy, Search`
- `e55ce9b audit: axe covers every public route type`
- `e818e3e Lighthouse script and contrast tests`
- `66b87a8 Work closing link uses the real enquiry type`
