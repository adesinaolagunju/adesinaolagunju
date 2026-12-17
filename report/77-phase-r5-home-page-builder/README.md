# 77 — Phase R5: home page builder

- **Date:** 17 December 2026
- **Status:** COMPLETED WITH WARNINGS (all work done and verified; one development-server caching problem found and worked around, §6)
- **Plan:** `report/72-ui-ux-redesign-proposal/09-site-builder-and-editable-text.md` §1, `06-public-page-designs.md` §1
- **Database:** migration `0044_home_layout` (one new table, additive) applied to the development database. No deploy, no commit.

---

## 1. What you can do now: Studio ▸ Site ▸ Home page

- Every block of the home page is listed in order: **Highlights strip, Pillars, Case studies, Journey, Articles, Initiatives and teaching, Services, Skills, Certifications, Gallery, Closing invitation.** Your name and photo (the hero) always come first.
- For each block:
  - **Show** on/off, and **↑ ↓** to change the order.
  - **Title**: leave it empty for the default ("Selected work", …). For the closing block, empty means the closing invitation from your profile.
  - **Intro line** (optional): one sentence under the title.
  - **How many** (case studies, milestones, articles, initiatives, services, skill groups, certificates, photos), within sensible limits.
  - **Which ones**, where it applies: *Featured items* or *Newest first*. The screen tells you how many featured items you have, for example "You have 1 featured article", because the Articles block today shows only one.
- A block with nothing published is marked "Nothing published yet: hidden on the site".
- **Start from a layout:** *Original* (the launch page), *Developer portfolio*, *Educator*, *Consultant*. A layout only fills in the list; nothing changes on the site until you **Save**.
- Saving is revision-checked, audited, and refreshes the home page only (new `home` cache tag).

**Your site now:** no layout is saved, so the home page is the launch page. A screenshot comparison shows **0 changed pixels** against yesterday.

## 2. Four new blocks (switched off until you turn them on)

They use content you already have:

| Block | Shows | Links to |
|---|---|---|
| **Services** ("How I can help") | Service cards with an "Available" badge and the short description | each service on /services |
| **Skills** ("Skills and tools") | Skill groups as cards with skill chips (featured skills first, up to 8 per group) | /experience |
| **Certifications** | The newest certificates with their image, issuer, year and a ✓ Verified mark (undated ones last) | /experience |
| **Gallery** ("From the gallery") | A strip of square photos (featured first, or newest) | each photo's page |

Screenshots of these with your real content are in §5.

## 3. What was built

| Area | Files |
|---|---|
| Rules: blocks, default titles, count limits, sources, the launch default, completion for older saved lists, validation, presets | `backend/core/home_layout.py` |
| Model `HomeLayout` (ordered JSON list, revision) | `backend/core/models.py`, migration `0044_home_layout` |
| Public `GET /api/v1/public/homepage` follows the layout: counts and sources applied; **data for a block is only queried when the block is on**; new fields `layout`, `services`, `skill_groups`, `credentials`, `gallery` | `backend/core/home_views.py` |
| Studio API `GET/POST /api/v1/admin/home-layout` (superuser, revision, audit; per-block "has content"; featured counts; presets) | `backend/core/home_layout_views.py`, `urls.py` |
| Frontend: layout parsing (anything malformed dropped; an older response without a layout renders the launch page), block renderer, 4 new blocks, styles (theme tokens only) | `frontend/lib/public-home.ts`, `components/public/homepage.tsx`, `app/globals.css` |
| Studio screen and wiring | `components/admin/site/home-layout-page.tsx`, `app/(admin)/admin/(studio)/home-page/page.tsx`, `studio-shell.tsx` (Site ▸ Home page), `lib/studio-allowlist.ts`, `app/api/studio/[resource]/route.ts`, `lib/public-revalidation.ts`, `lib/public-tags.ts` |

## 4. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18.7) | **292 tests OK** (+7) |
| `makemigrations --check`, `spectacular --validate` / `gen:api` | Pass; schema regenerated |
| Frontend `tsc`, `npm run lint` | Pass, 0 warnings |
| Frontend unit | **235 passed** (+1) |
| Playwright e2e (production build, fixture backend) | **171 passed, 0 failed**, 10 skipped |

New:
- `backend/tests/test_home_layout.py`: the default equals the launch page; order, titles, intros, completion; validation (unknown or duplicate blocks, counts out of range, booleans as counts, bad sources, extra fields, long text); the public payload follows a saved layout (newest certificates first, undated last; featured skills first and drafts hidden; "Newest first" articles); revision conflict; audit; superuser-only; **at most 30 queries with every block on**.
- `frontend/tests/unit/brand/homepage.test.tsx`: renders in the saved order with titles, intros and counts; blocks not in the layout are not shown.
- `frontend/tests/e2e/specs/home-layout.spec.ts`: the default order; in the Studio, show Services, move it to the top, rename it, add an intro, show Certifications, hide Pillars, save; the public page follows; the launch layout is restored.
- Updated: `studio-foundation.spec.ts` (sidebar adds "Home page"), `test_ci_permissions.py` (68 admin write endpoints).

## 5. Screenshots

`assets/before/home-desktop.png` (after R4) and `assets/after/`:
- `home-default-desktop.png`, `home-default-mobile.png`: your site now (launch layout; identical to before).
- `home-portfolio-layout-desktop.png`, `home-portfolio-layout-mobile.png`, `block-services.png`, `block-skills.png`, `block-certifications.png`: the **Developer portfolio** layout with your real content.
- `studio-home-page.png`: the Studio screen (e2e fixture).

How the portfolio screenshots were taken: the layout was saved directly in the development database before the dev server started, the screenshots were taken, and the row was then **deleted** (no layout had existed before). The site was checked afterwards: launch order, as before.

## 6. Warnings

1. **Stale styles in the development server (worked around).** The new block styles were added to `globals.css` while no dev server was running. Two fresh `next dev` starts then served the *older* compiled stylesheet from the dev cache (`frontend/.next/dev`, about 630 MB), so the new blocks looked unstyled; touching the file did not help. The production build was correct. Moving the dev cache aside fixed it at once. The old cache is in the session scratchpad and is safe to delete; Next.js rebuilt a fresh one. **If styles ever look out of date in development, stop `npm run dev`, delete `frontend/.next/dev`, and start again.**
2. Not verified in your real Studio (no sign-in used). The screen is covered by the fixture e2e and the API by backend tests.
3. Hero button labels ("Explore my work", …) and the closing buttons are still fixed English text; editing every public word is R6 (Site text).

## 7. Owner actions (optional)

- Open **Site ▸ Home page**, try **Developer portfolio**, and save if you like it (**Original** restores the launch page).
- Mark 3–4 articles as **featured**, or set Articles to **Newest first**: today only one featured article shows.
- Mark a few photos as featured if you turn on the Gallery block.

## 8. Next

R3 (design system: Radix + shadcn-style components, tokens only) or R6 (site text and simple pages: Now, Uses, Press kit).
