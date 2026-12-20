# 97 — Phase R12 part 2: launch (theme-coloured share images, "not found" pages, the rehearsal on real content, launch checklist)

- **Date:** 20 December 2026
- **Status:** COMPLETED. R12 part 2 of 2, the last phase of the redesign roadmap (report 72).
- **Plan:** roadmap row R12 (before/after report, owner sign-off) and report 96 §8.
- **Database:** no new migration. The launch applies only `0049` to production (§5). No deploy, no commit.

---

## 1. What you get

**Share images, browser icons and the app manifest now use your theme's colours.** Before, they were fixed to the
Original navy and gold. If you publish another preset (or custom colours) in Appearance, these follow it:
- the default share image (`/opengraph-image`) and the per-page ones for case studies, articles and the rest
  (`/og/...`);
- the browser-tab icon (`/icon`), the phone home-screen icon (`/apple-icon`) and the manifest's `theme_color` and
  `background_color`.

They map to your theme like this: background = primary, text = text on primary, label = highlight, manifest
background = page background. With Original (your current look) nothing visible changes.

**"Not found" pages are tested for every kind of missing address.** You chose to keep today's behaviour (§4): missing
items show "not found", are marked `noindex` for search engines, and never include hidden content.

**A full launch rehearsal on a copy of your real content.** Your live site runs older code (GitHub stops at R10
part 3). I copied your production database read-only, applied the new migration to the copy, ran the new site on it
locally, and took full-page screenshots of the same 12 pages, at the same two sizes, as the "before" set in report 72.
The rehearsal found one real bug, now fixed (§3.2). The copy was then deleted.

**A launch checklist** (§5): what happens when you push, what to check afterwards, and what to tidy up.

## 2. What was built

| Area | Files |
|---|---|
| Theme colours for images | `frontend/lib/brand-colours.ts` (new): `brandColours()` reads the published theme (`getPublicTheme()`) and returns background, text, accent and page colours, falling back to Original. |
| Share images | `frontend/lib/og-card.tsx` (`OgCard` takes a `colours` prop), `app/og/[kind]/[slug]/route.tsx`, `app/opengraph-image.tsx` |
| Icons and manifest | `app/icon.tsx`, `app/apple-icon.tsx`, `app/manifest.ts` |
| Colour lint | `scripts/check-colours.mjs`: those six files left the allow-list for hard-coded colours. |
| Phone layout fix | `app/globals.css`: `.about-layout` has one `minmax(0, 1fr)` column and `.about-aside` `min-width: 0` (§3.2). |
| Tests (e2e) | `tests/e2e/specs/launch-r12.spec.ts` (new, 3 tests): missing pages; share images, icons and manifest following a newly published preset and back; no public page scrolls sideways at 320 px. |

## 3. The rehearsal on your real content

### 3.1 How it was done
1. `pg_dump` of the production database (read-only: a dump only reads), 405 KB, into a private folder
   (`/tmp/opencode/rehearsal`, mode 700).
2. Restored into the disposable local PostgreSQL as a separate `rehearsal` database. Production was not written to.
3. `migrate` on the copy: only `0049_primary_profile_and_notification_email` was pending. It applied cleanly and
   marked `ade123` as the primary profile (the only published one). The five draft test profiles (`dbg1`, `dbg2`,
   `dbg-date`, `dbg-date2`, `dbg-date3`) stayed non-primary.
4. The backend ran locally against the copy with throwaway secrets and **no** email, Cloudinary upload or analytics
   keys (nothing could send mail or change your media). Images came from your Cloudinary account's public URLs.
5. A production build of the new frontend, with `SITE_PROFILE_SLUG` empty, so it used the new "primary profile"
   lookup, which returned `ade123`.
6. Screenshots of 12 pages at 1440 px and 390 px (`assets/after/`), plus checks on each page: status, error text,
   broken images and sideways scroll.
7. Afterwards: the `rehearsal` database was dropped; the dump and the env files were overwritten and deleted.

### 3.2 What it found
| Check | Result |
|---|---|
| All 24 page loads (12 pages × 2 sizes) | status 200, no "temporarily unavailable", no "not found", **0 broken images** |
| Sideways scroll | **`/about` on a phone was 219 px too wide.** Your six About sections (Introduction … Influences) made the contents row wider than the screen, and the grid column grew with it instead of letting the row scroll. The fixture's shorter row hid this. **Fixed** (one CSS rule); after the fix, all 24 loads have 0 px overflow. A new test checks every key page at 320 px. |
| Share images | `/opengraph-image`, case-study and article images: 200, PNG, Original navy with gold label (`assets/after/share-image-*.png`) |
| Icons, manifest | 200; manifest `theme_color #14213D`, `background_color #FAFAF7` (Original) |
| Missing pages | unknown album: "not found" + `noindex`; switched-off `/library`: 404; `/no-such-page`: 404 |
| Page load time (local, includes lazy images) | 1.3–7.1 s per full-page capture; not a speed measurement (the backend ran in debug mode on this laptop) |

### 3.3 Before and after
`assets/after/<page>-desktop.png` and `-mobile.png` match `report/72-ui-ux-redesign-proposal/assets/before/` name for
name: home, about, experience, work, work-aice, services, insights, article, initiatives, gallery, contact,
admin-login.
- **Home** looks almost the same: the roadmap kept its structure. The header changed: monogram, search with its
  keyboard hint, and the light/dark toggle. The floating "N" button in the "before" shot appears to be Next.js's
  development indicator (those shots came from a development server); production builds don't show it.
- **About** is the R7 layout: introduction with photo and "At a glance" card, a contents row that scrolls on phones,
  and the story as chapters.
- **Article** has breadcrumbs, a byline with photo, share buttons, "On this page", an author card, tags and related
  articles.
- The other pages show the R7–R10 redesigns with your real text and photos.

## 4. Decisions
- **Keep soft 404s (your choice).** With Cache Components, Next.js sends the page shell, and with it the 200 status,
  before a page finds out that its item is missing (Next.js docs, "Streaming › The HTTP contract"). So missing articles,
  case studies, photos, albums and topics return 200 with `noindex` and a "not found" page. Search engines treat that
  as not found. A real 404 would need an existence check before every visit, which would be slow while the Render
  backend wakes up. Addresses that match no route, and some switched-off pages (for example `/library`), already return
  404. Switched-off `/speaking` redirects to `/initiatives#speaking` on purpose (phase R10).
- **Image colours come from the theme's light mode.** Share images and icons have no dark mode; the light primary is
  the brand colour.
- **The rehearsal used a copy, not production.** You chose it over deploying first, so the migration was tested on
  real data before going live.

## 5. Launch checklist

### 5.1 Before you push
- [ ] Read this report and look at `assets/after/` next to the "before" set.
- [ ] Commit (I'll ask).
- [ ] No new environment settings are needed:
  - Vercel: keep `SITE_PROFILE_SLUG=ade123`, or leave it empty to use the primary profile (both give the same site).
  - Render: `SETUP_TOKEN` is **not** needed (setup is closed because you have an account and a profile).

### 5.2 What happens when you push `main`
- **Render (backend)** runs `python manage.py migrate --noinput` on start (`render.yaml`). It will apply **only
  `0049`** (production is at `0048`, checked read-only today). It adds a nullable "primary" flag and a notification
  address; both are additive. Rehearsed: OK, `ade123` becomes primary.
- **Vercel (frontend)** builds the new site. If Vercel finishes first, the new pages may briefly call the backend
  before `0049` exists; with `SITE_PROFILE_SLUG=ade123` set they work anyway.
- 8 commits go up: the 7 that are only on this laptop (since R10 part 3) plus this phase's; about 390 files changed.

### 5.3 Right after deploying (about 10 minutes)
- [ ] Open the home page, `/about` on your phone, a case study and an article.
- [ ] Studio › Settings › Site: your profile shows as **Primary**.
- [ ] Studio › Appearance: the contrast report is all green.
- [ ] Paste a case-study link into a chat app or LinkedIn's post inspector: the preview image appears.
- [ ] Open a made-up address, for example `/insights/does-not-exist`: "not found".
- [ ] Submit the contact form once: the message arrives (email settings didn't change, but it's the one outside service).

### 5.4 Tidy up (whenever you like)
- [ ] Delete the five draft test profiles (`dbg1`, `dbg2`, `dbg-date`, `dbg-date2`, `dbg-date3`) in Settings › Site.
- [ ] Turn on Vercel Speed Insights (or watch Chrome's field data) for "measure first" (report 96 §6.1); look again
  in a few weeks.
- [ ] Search Console: request indexing of the home page so the new titles and share images are picked up.

### 5.5 If something goes wrong
- Vercel: "Instant rollback" to the previous deployment. The old frontend works with the migrated database (0049 is
  additive).
- Render: redeploy the previous commit. Reversing 0049 is not needed for that; `migrate core 0048` would undo it
  if ever required.

## 6. Results
| Check | Result |
|---|---|
| Backend | **363 OK** (unchanged; no backend code changed) |
| Frontend unit (Vitest) | **358 passed**. One existing test (case-study editor, Ctrl+S) took 5.03 s once while a production build ran alongside the suite. It takes 1.4 s on its own; it now has a 30 s timeout, like the setup-wizard test in R12 part 1. |
| Playwright e2e | New: `launch-r12` (3 tests). **Full suite, run alone: 268 passed, 0 failed, 24 skipped** in 11.4 minutes (the usual 10 skips plus the 14 on-request visual comparisons). A first run, made while the backend and unit tests also ran, took 20.6 minutes and had 3 click/wait timeouts (two dark-mode overlay tests and the experience editor). All 3 passed when rerun alone, and in the full run above. |
| `tsc`, `eslint`, `lint:colours` | clean |
| Rehearsal on real content | §3.2: 24 page loads OK, 1 bug found and fixed |

## 7. Warnings
1. **The rehearsal ran on this laptop, not on Vercel and Render.** It proves the code, migration and real content work
   together; it can't prove hosting settings. §5.3 covers that.
2. **Speed is still "measure first"** (report 96 §6.1). The rehearsal's load times aren't comparable to real visits.
3. **Soft 404s stay** (§4, your choice): missing items return 200 with `noindex`, not 404.
4. The `opencode` file at the repository root shows as modified. It was not touched.

## 8. Owner actions
- Commit when you are happy.
- Sign off the redesign (roadmap R12), then push when you choose and follow §5.
