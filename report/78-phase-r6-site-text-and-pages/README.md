# 78 — Phase R6: site text and simple pages (Now, Uses, Press kit)

- **Date:** 17 December 2026
- **Status:** COMPLETED
- **Plan:** `report/72-ui-ux-redesign-proposal/09-site-builder-and-editable-text.md` §3–4; owner decision 4 (Now, Uses, Press kit next, behind switches that start off)
- **Database:** migration `0045_site_text_and_pages` (two new tables, additive) applied to the development database. No deploy, no commit.

---

## 1. What you can do now

### Studio ▸ Site ▸ Site text
About 35 public phrases, grouped by page (Home page, Work, Insights, Services, Gallery, Initiatives, Experience, About, Contact, Footer):
- **Home:** the three hero buttons **and where they go**, "Read the case study", "Read my story", the closing buttons (and the first one's link).
- **Pages:** titles, small labels above them and intro lines (Work, Insights, Services, Gallery, Initiatives, Contact), the Services button and "How I work", the Contact headings, "Download résumé (PDF)", the note under Influences.
- **Footer:** "Explore", "Resources", "Back to top".

Each field shows the default in grey. Empty means default, and **Use the default** resets a field. A search box finds any text. Link fields accept only a path on your site, an https address, mailto: or tel:; anything else is refused. Saving is revision-checked and audited, and updates every page.

### Studio ▸ Site ▸ Pages
Three tabs, **Now**, **Uses** and **Press kit**. Each has:
- **Show this page on the site** (off by default; a hidden page returns "not found").
  *Correction (report 79 §4): anonymous visitors get the not-found page with status 200 and `noindex`; signed-in browsers get a 404.*
- A title, an optional intro, the **same rich-text editor as articles** (headings, lists, links, images, tables…), and an optional search description.
- When switched on, the page is at `/now`, `/uses` or `/press`, appears in the **footer menu** (you can move it to the header in Header & footer), joins the **sitemap**, and shows "Last updated …".
- **Now** warns you when it hasn't been updated for 60 days.

Page text goes through the backend's existing Tiptap validator and renderer (the same sanitised pipeline as articles), so a `javascript:` link, for example, is refused.

**Your site now:** no wording changed and no page is switched on. Home page: **0 changed pixels** against R5.

## 2. What was built

| Area | Files |
|---|---|
| Wording registry (keys, groups, defaults, limits, link rule) and validation | `backend/core/site_text.py` |
| Models `SiteText` (overrides JSON) and `SitePage` (now/uses/press; `enabled`; Tiptap body + rendered HTML) | `backend/core/models.py`, migration `0045` |
| Studio APIs `GET/POST /api/v1/admin/site-text`, `GET/POST /api/v1/admin/site-pages`; public `GET /api/v1/public/pages/<slug>/<kind>` (404 unless switched on) | `backend/core/site_text_views.py`, `urls.py` |
| Site data gains `copy` (overrides); switched-on pages join the navigation keys and the footer menu (Header & footer can move them) | `backend/core/content_views.py`, `serializers.py`, `chrome.py` |
| Frontend defaults (must equal the backend registry; a backend test compares them), override parsing (unsafe links dropped), `getSiteCopy()` | `frontend/lib/site-copy.ts`, `lib/public-site.ts`, `lib/site-chrome.ts` |
| Wording applied | `components/public/homepage.tsx`, `portfolio-pages.tsx`, `portfolio-grid.tsx`, `services-pages.tsx`, `career-pages.tsx`, `about-page.tsx`, `professional-pages.tsx`, `shell.tsx`, `app/(public)/insights`, `gallery`, `contact` pages |
| Public pages `/now`, `/uses`, `/press` with metadata | `lib/public-pages.ts`, `components/public/site-page.tsx`, `app/(public)/{now,uses,press}/page.tsx` |
| Studio screens and wiring | `components/admin/site/site-text-page.tsx`, `site-pages-page.tsx`, `app/(admin)/admin/(studio)/{site-text,pages}`, `studio-shell.tsx`, `lib/studio-allowlist.ts`, `app/api/studio/[resource]/route.ts`, `lib/public-revalidation.ts`, `lib/public-tags.ts` (`pages` tag) |

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18.7) | **297 tests OK** (+5) |
| `makemigrations --check`, `spectacular --validate` / `gen:api` | Pass |
| Frontend `tsc`, `npm run lint` | Pass, 0 warnings |
| Frontend unit | **239 passed** (+4) |
| Playwright e2e (production build, fixture backend) | **173 passed, 0 failed**, 10 skipped |

New:
- `backend/tests/test_site_text_and_pages.py`: wording validation (unknown keys, lengths, types, unsafe links), only real overrides stored; **frontend defaults equal the registry**; the round trip (Studio → site data); revision conflict; audit; pages hidden until switched on (404, not in the navigation or footer); switched on: rendered HTML with heading ids, meta description from the text, footer link `/now`; unsafe link in page text refused; unknown kind refused; superuser-only.
- `frontend/tests/unit/brand/site-copy.test.tsx`: override parsing, defaults, the new pages in the launch footer only when switched on, home buttons following the wording and links.
- `frontend/tests/e2e/specs/site-text-and-pages.spec.ts`: change the Work title and a hero button (an unsafe link refused first), then see both on the site and reset; Now is 404, switch it on with text, see it at /now with "Last updated" and in the footer menu, switch it off, 404 again.
- Updated: `test_site_chrome.py` (the launch menu excludes the R6 pages), `test_ci_permissions.py` (70 admin write endpoints), `studio-foundation.spec.ts` (sidebar adds Site text and Pages). The e2e fixture now appends built-in pages missing from a saved menu, as the backend does.

## 4. Screenshots

`assets/after/`: `home-desktop.png` (your site, unchanged), `studio-site-text.png`, `studio-pages-now.png`, `public-now-page.png` (Studio screens and a published Now page from the e2e fixture; no sign-in to your real Studio was used).

## 5. Notes

- The Redirect table from the plan is **not needed yet**: page addresses never change (only names do), and Now/Uses/Press have fixed addresses. It will come with the first feature that can change an address.
- The new styles appeared on your running dev server normally this time (the file changed while the server was running; see report 77 §6 for the earlier cache problem).
- Wording is English. The storage is per key, so translations can be added later.

## 6. Owner actions (optional)

- **Site ▸ Pages ▸ Now:** write 3–5 lines about what you are doing this month and switch it on.
- **Press kit:** add a 50-word and a 150-word biography and a link to a downloadable portrait.
- **Site text:** for example, set the hero's first button to "See my products".

## 7. Next

R3 (design system: Radix + shadcn-style components, tokens only) or R10's first content types (Testimonials, Services pricing, /links) behind their switches.
