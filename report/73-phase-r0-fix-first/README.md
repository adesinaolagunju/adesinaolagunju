# 73 — Phase R0: fix first (Experience page, gallery lightbox, author name, empty groups, dates, blurry cover)

- **Date:** 16 December 2026
- **Status:** COMPLETED WITH WARNINGS (all R0 items done and verified; 4 Playwright failures already existed before R0, see §5)
- **Plan:** `report/72-ui-ux-redesign-proposal/15-implementation-roadmap.md` (R0) and `13-quality-and-performance-prerequisites.md`
- **Owner decisions** recorded in `report/72-ui-ux-redesign-proposal/15-implementation-roadmap.md` §"Owner decisions (16 Dec 2026)".
- **Safety:** no migration, no database write, no deploy, no commit. The configured database was only read: the endpoint timing in §2 ran in read-only requests against the dev servers.

---

## 1. What changed

| # | Problem | Fix | Files |
|---|---|---|---|
| 1 | `/experience` never loaded: the career API ran **140 queries (31–34 s)** | Load organisations, skills and certificate media **once** per request (`CareerLookup`); `select_related('organization')` on roles, education and credentials. Output is byte-for-byte identical to before (compared on the real data). | `backend/core/career_serializers.py`, `backend/core/career_views.py` |
| 2 | Gallery lightbox always visible under the grid | `display: grid` now only applies to `.gallery-dialog[open]`; a closed dialog is `display: none` | `frontend/app/globals.css` |
| 3 | Article byline showed the sign-in username ("By adesina-olagunju") | New `public_author_name()`: the profile owner is shown by the profile's **display name**; any other author keeps full name, then username. Used by the article API and the discovery/`llms` feed. `profile` added to `select_related` (no extra queries). | `backend/core/article_services.py`, `article_serializers.py`, `article_views.py`, `knowledge_views.py` |
| 4 | "Nothing published here yet" headings on `/initiatives` | Groups with nothing published are not rendered; the contents links list only the groups that exist | `frontend/components/public/professional-pages.tsx` |
| 5 | "Dates withheld" on work cards and case studies | The date line (and the "Dates" row) is simply omitted when there is no date; "Ongoing" still shows | `frontend/components/public/portfolio-pages.tsx`, `portfolio-grid.tsx` |
| 6 | Blurry, huge cover on `/insights` | **Root cause was layout, not only image size:** the row grid is `1fr 240px`, but a CSS rule moved the text after the image, so the 554 px image filled the wide column and the text was squeezed into 240 px. The thumbnail now sits in the 240 px column. A guard (`max-width` = the image's real width) stops covers on the list and the article page from being enlarged beyond their source. | `frontend/app/globals.css`, `components/public/insights-card.tsx`, `components/public/article-pages.tsx` |

## 2. Measured result (real data, same dev database)

| Endpoint | Before | After |
|---|---|---|
| `GET /api/v1/public/career/ade123` | 140 queries, 31.0–34.1 s | **12 queries, 3.9–4.0 s** |
| `GET /api/v1/public/site-settings/ade123` | 11 queries, 2.2 s | unchanged (not in R0 scope) |

The remaining 4 s is mostly network latency: about 220–330 ms per query between this machine and the database (Supabase, eu-west-1). Queries are now constant (they don't grow with the number of roles or certificates). Putting the backend and the database in the same region would cut it further (owner/hosting action, §6).

## 3. Tests

| Suite | Result |
|---|---|
| Backend, full suite (disposable PostgreSQL 18.7 on `127.0.0.1:55432`, data in the session scratchpad) | **260 tests, OK** |
| `manage.py makemigrations --check` | No changes detected |
| Frontend `tsc --noEmit` | Pass |
| Frontend ESLint (changed files) | Pass |
| Frontend unit (Vitest) | **216 passed** (33 files) |
| Playwright e2e (production build, fixture backend) | **158 passed, 10 skipped, 4 failed** (the 4 failures already existed before R0, §5) |

New and changed tests:
- `backend/tests/test_performance.py` → `PublicCareerQueryBudgetTests`
  - the career endpoint uses ≤ 15 queries **and the same number for 2 items as for 12** (it failed this before the fix);
  - visibility unchanged: private skills hidden, private media never exposed, an unpublished organisation falls back to the typed name, hidden skill groups excluded, skills sorted case-insensitively.
- `backend/tests/test_phase8a_backend.py` → `PublicAuthorNameTests` (owner shows display name; another author keeps full name, then username). The existing discovery test was updated from the old username expectation to the display name (intended change).
- `frontend/tests/e2e/specs/insights-work-gallery.spec.ts` → "gallery lightbox (R0)": hidden on load, visible after opening a photo, hidden after Escape.
- `frontend/tests/e2e/specs/about-experience-services.spec.ts` → the `/initiatives` test now expects empty groups **not** to render (it previously required all four headings).

How e2e was run without disturbing your dev server: the frontend was copied to the session scratchpad (with its own `node_modules`), built with `npm run build:e2e` and tested there, then the copy was deleted.

## 4. Before / after screenshots

`assets/before/` (taken earlier today) and `assets/after/` (after R0), desktop 1440 px and mobile 390 px:

| Page | What to look at |
|---|---|
| `experience-*` | Before: "This page is temporarily unavailable". After: 5 roles, education, 16 skill groups and **18 certificates with images**. |
| `gallery-*` + `after/gallery-lightbox-open-desktop.png` | Before: a navy lightbox panel stuck under the grid. After: gone; it opens only when a photo is clicked (DOM check: hidden on load, visible after click). |
| `insights-*` | Before: huge blurry map with the text squeezed into a narrow column. After: text in the wide column, small sharp thumbnail on the right. |
| `article-*` | Byline and author box now read "Adesina Olagunju". |
| `initiatives-*` | The empty "Speaking" and "Media appearances" headings are gone. |
| `work-*`, `work-aice-*` | "Dates withheld" is gone. |

Note: the full-page captures on mobile were taken without scrolling, so lazily loaded certificate images can appear as empty frames in `after/experience-mobile.png`. The desktop capture was retaken after scrolling: all 18 images load.

## 5. Warnings

1. **4 Playwright failures already existed before R0.** In the scratchpad copy (not your project), I reverted the 6 R0 frontend files to their committed versions, rebuilt, and reran the 4 specs: the same 4 failed. They come from the **uncommitted Studio changes in the working tree before this session** (`editor-shell.tsx`, `list-view.tsx`, `insights-editor.tsx` …):
   - `dashboard-attention.spec.ts`: no "Publish" button found in the "Editor actions" toolbar after unpublishing;
   - `insights-editor.spec.ts`: the "Address (slug)" field is not found after publishing;
   - `work-editor.spec.ts`: two links now match the case-study title in the Work list (title link + "Edit" button link), so the test's selector is ambiguous;
   - `llms.spec.ts`: a private-image fixture article still appears, most likely because the dashboard test failed halfway and left it published (follow-on failure).
   These should be fixed (in the tests or the Studio components) before the Studio work in R8/R9. They are not R0 regressions.
2. **Dev servers.** While the test suites were running, the backend servers on ports 8000 and 8001 and the frontend servers on 3000 and 3005 stopped. **Update:** the owner confirmed they stopped them manually; nothing in this session caused it. To take the "after" screenshots I started the **backend on 8001** and the **frontend on 3005**; 8000 and 3000 were not restarted.
3. The remaining career response time (about 4 s) depends on the database distance; see §6.

## 6. Owner actions

- Optional: publish the 16 draft case-study sections in the Studio (`report/72-ui-ux-redesign-proposal/14-owner-content-checklist.md`), since the case-study main column is still empty for that reason (content, not code).
- Optional (hosting): run the backend in the same region as the database to cut response times.
- **Needed before R1 + R2 can be applied to your running site (see §7).**

## 7. Next: R1 + R2, and the decision it needs (answered)

**Answer (16 Dec 2026): the `backend/.env` database is for development only.** R1 + R2 went ahead; see `report/74-phase-r1-r2-theme-and-social-icons/README.md`.


R1 (theme) and R2 (social icons) add **new tables and columns**. They are additive (nothing is renamed or dropped), but:
- The code for R2 reads new `SocialLink` columns. Until the migration is applied to the database your site uses, the site-settings API would fail, and so would every public page.
- The database in `backend/.env` is a remote Supabase PostgreSQL. `DEVELOPMENT_POLICY.md` allows migrations only on an **explicitly identified safe development target**, and I can't tell whether this database is also your live site's database.

So before R1 + R2, I need you to say which of these applies:
1. **The Supabase database in `backend/.env` is safe for development** → I build and test R1 + R2 on the disposable database, then apply the additive migrations to it (with your go-ahead at that moment).
2. **It is the live database** → I build and test R1 + R2 on the disposable database only, and run the dev site against a local copy for screenshots. You apply the migrations to the live database yourself at deploy time.
3. **You give me another development database URL** (local or a separate Supabase project).
