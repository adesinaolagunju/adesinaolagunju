# 72 — UI/UX redesign proposal: public site and Studio

- **Date:** 16 December 2026
- **Status:** COMPLETED (analysis and proposals). **No code, migration or data was changed.**
- **Request:** study the whole app, the database and how its content appears on the public site and in the Studio. Then propose how to restructure both into a professional, beautiful personal-brand platform where almost everything (including brand colours and social links with icons) is controlled from the database, so any owner can build a brand site without code.

## How this was studied

1. Read `DEVELOPMENT_POLICY.md`, `AGENTS.md`, `frontend/AGENTS.md`, `HANDOFF.md` and the latest audit (`report/70-current-state-audit/01-current-state-audit.md`).
2. Read the models (`backend/core/models.py`), the public and Studio views, the public components, the Studio components and `app/globals.css`.
3. Read **every table** in the configured development database inside a read-only transaction. Personal messages and secrets were not printed.
4. Took full-page screenshots of every public page at desktop (1440 px) and mobile (390 px) from the running dev server: `assets/before/`.
5. Measured the slow Experience page (query count and timing).

## Files

| File | Contents |
|---|---|
| [01-current-state-findings.md](01-current-state-findings.md) | What is in the database, and page-by-page problems on the public site and in the Studio |
| [02-design-vision-and-principles.md](02-design-vision-and-principles.md) | Goal, visitor types, brand personality, design principles, visual direction, success measures |
| [03-theme-and-brand-color-system.md](03-theme-and-brand-color-system.md) | **Owner-chosen brand colours**, palettes, fonts, style, dark mode, Appearance screen, contrast safety, model |
| [04-social-links-and-contact-icons.md](04-social-links-and-contact-icons.md) | **Social platforms dropdown with icons**, about 50 platforms, placements, WhatsApp/email as icon buttons |
| [05-public-site-structure-navigation-header-footer.md](05-public-site-structure-navigation-header-footer.md) | New site map, header, **footer redesign**, global UX features, redirects |
| [06-public-page-designs.md](06-public-page-designs.md) | Wireframes for Home, About, Résumé, Work, Case study, Services, Insights, Article, Impact, Speaking, Gallery, Library, Contact, Links, Now/Uses, Press |
| [07-design-system-and-components.md](07-design-system-and-components.md) | Tokens, component inventory, rules, suggested libraries, accessibility checklist |
| [08-admin-studio-restructure.md](08-admin-studio-restructure.md) | New Studio navigation, top bar, dashboard, list and editor patterns, per-screen improvements |
| [09-site-builder-and-editable-text.md](09-site-builder-and-editable-text.md) | Home page builder, navigation/header/footer builder, all public text in the database, simple pages, SEO settings |
| [10-new-content-types-and-fields.md](10-new-content-types-and-fields.md) | New fields and sections: testimonials, stats, FAQ, pricing, awards, languages, speaking, links page, library … |
| [11-no-code-product-for-any-owner.md](11-no-code-product-for-any-owner.md) | Removing env/code dependencies, setup wizard, import/export, single vs multi-owner options, security |
| [12-data-model-and-api-summary.md](12-data-model-and-api-summary.md) | All model and API changes in one place, plus the migration plan |
| [13-quality-and-performance-prerequisites.md](13-quality-and-performance-prerequisites.md) | Bugs found: **Experience page down (140 queries, about 34 s)**, gallery lightbox always visible, empty case studies … |
| [14-owner-content-checklist.md](14-owner-content-checklist.md) | Content fixes you can make today in the Studio (no code) |
| [15-implementation-roadmap.md](15-implementation-roadmap.md) | Phases R0–R12, sizes, dependencies, decisions needed, testing strategy |

## Key findings in short

1. **Content is rich; presentation is plain.** A strong story, 18 verified certificates, 75 skills, 5 products and 3 essays are shown mostly as long text, underlined links and a text-only footer.
2. **Two visible bugs:** `/experience` never loads (the backend endpoint makes 140 queries, about 34 s, while the frontend waits at most 10 s by default), and the gallery lightbox panel is always visible under the grid.
3. **Case studies look empty** because all 16 case-study sections are still drafts.
4. **Brand, layout and wording are in code:** colours in `globals.css`, home sections and labels in components, navigation in `lib/public-site.ts`, some settings in env variables.
5. **Social links have no platform type**, so icons are impossible today.

## Top recommendations

1. Fix the two bugs and publish the case-study sections (file 13, file 14).
2. Build the **theme engine and Appearance screen** (file 03) and the **social platform registry with icon buttons** (file 04). These are the two features the owner asked for by name.
3. Redesign the **header and footer** (file 05), then the **home page builder** (file 09), then the remaining pages (file 06).
4. Rebuild the **Studio shell and editors** (file 08) with icons, grouped navigation, side panels and live preview.
5. Add **testimonials, stats, pricing, FAQ** and a **/links** page (file 10). Then the **setup wizard and import/export** (file 11) to make it a true no-code product.

## Verification

- Done: database read (read-only transaction), 24 screenshots, endpoint query count and timing, DOM check of the gallery dialog.
- Not done: Studio screenshots on the real data (no sign-in was used), Lighthouse/axe runs, and any implementation.

## Warnings and owner actions

- **Owner action:** answer the decision questions in `15-implementation-roadmap.md` before implementation starts.
- **Owner action:** the content fixes in `14-owner-content-checklist.md` can be done now in the Studio.
- **Warning:** the working tree already had uncommitted changes from earlier work (for example `backend/core/migrations/0041_enquiry_types.py`). This report did not touch them.
- **Warning:** the database round-trip of about 220 ms per query suggests the backend and the database are in different regions. Co-locating them will speed up every page.
- Nothing was committed, pushed or deployed.
