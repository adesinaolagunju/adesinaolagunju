# START HERE (new session): read `report/82-next-session-brief/README.md`

It has the rules, the current state, what remains (R3, R7, R8, R9, R11, R12 and leftovers), the test commands and
known gotchas. Ask the owner which phase to do next (R3 suggested) and whether to commit R10 part 3 first.

---

# HANDOFF: Phase R10 part 3 (Speaking page, Library) — COMPLETED WITH WARNINGS (18 Dec 2026)

Report: `report/81-phase-r10c-speaking-and-library/README.md`. Studio ▸ Content ▸ Speaking (topics with formats, audience,
length; past talks come from Initiatives ▸ Speaking) and ▸ Library (books by shelf with optional public cover, quotes).
/speaking and /library behind new switches in Features (both off); when on they join the footer menu and sitemap.
Migration 0048 (additive) applied to the dev database; site unchanged (Home and Services 0 pixels changed).
Fixed: the Phase 5b permanent redirect /speaking -> /initiatives#speaking (next.config.ts) blocked the new page; it is
removed and the page now redirects there itself while switched off. Backend 309 OK, unit 257, e2e 183 passed / 0 failed /
10 skipped. Nothing committed or deployed.

Warning (pre-existing, dev only): on `next dev`, switched-off pages (/library, /now, /links) render blank instead of
"Page not found"; the production build is correct (report 81 §4). If the dev server prints Turbopack "task is missing"
panics, stop it, move `frontend/.next/dev` aside and restart (a broken cache was moved to `.next/dev-broken-20261218-0906`).

Done so far: R0, R1+R2, R4, e2e green, R5, R6, R10 parts 1–3 (reports 73–81). **Next:** R3 (design system), R7 (page
redesigns, incl. awards/languages in the résumé PDF), R8/R9 (Studio), R11, or R12 (soft 404s and the dev blank page).
Production needs migrations 0042–0048 at deploy time (all additive).

---

# HANDOFF: Phase R10 part 2 (Stats band, How I work, FAQ, Awards, Languages) — COMPLETED (17 Dec 2026)

Report: `report/80-phase-r10b-stats-steps-faq-awards-languages/README.md`. Studio ▸ Content ▸ More content (five tabs, one
generic ordered-list editor). Stats show via a new home block (off in Original); How I work replaces the default steps
once published; FAQ, Awards, Languages behind new switches in Features. Migration 0047 (additive) applied to the dev
database; nothing shown yet (Home and Services 0 pixels changed). Backend 306 OK, unit 253, e2e 181 passed / 0 failed /
10 skipped. Nothing committed or deployed. Dev servers on 8001 and 3005.

Done so far: R0, R1+R2, R4, e2e green, R5, R6, R10 parts 1–2 (reports 73–80). **Next:** R10 part 3 (Speaking topics and
page, Library) or R3 (design system). Production needs migrations 0042–0047 at deploy time (all additive). Open item for
R12: soft 404s for anonymous visitors (report 79 §4).

---

# HANDOFF: Phase R10 part 1 (Features, Testimonials, Service prices, Links page) — COMPLETED (17 Dec 2026)

Report: `report/79-phase-r10-testimonials-pricing-links/README.md`. Studio ▸ Site ▸ Features (three switches, all off),
Content ▸ Testimonials (permission required to publish; shown under services, on case studies and in a new home block),
price fields on Services ("From ₦… / $… per …" or "Contact for a quote", with preview), Site ▸ Links page (/links, ordered
buttons). Migration 0046 (additive) applied to the dev database; every switch off, site unchanged (0 pixels). Backend
302 OK, unit 248, e2e 177 passed / 0 failed / 10 skipped. Nothing committed or deployed. Dev servers on 8001 and 3005.

Found (pre-existing, not changed): for anonymous visitors, hidden pages and unknown articles/case studies/photos are
"soft 404s" (200 + noindex) because pages stream; see report 79 §4. Suggested for R12.

Done so far: R0, R1+R2, R4, e2e green, R5, R6, R10 part 1 (reports 73–79). **Next:** R10 part 2 (Speaking, Library,
Awards, Languages, FAQ, Stats band, How I work steps) or R3 (design system). Production needs migrations 0042–0046 at
deploy time (all additive).

---

# HANDOFF: Phase R6 (site text and simple pages) — COMPLETED (17 Dec 2026)

Report: `report/78-phase-r6-site-text-and-pages/README.md`. Studio ▸ Site ▸ Site text (about 35 public phrases and button
links, defaults shown, reset per field) and Site ▸ Pages (Now, Uses, Press kit; rich text; off until switched on; then
in the footer menu and sitemap). Migration 0045 (additive) applied to the dev database; nothing switched on, wording
unchanged (0 pixels changed). Backend 297 OK, unit 239, e2e 173 passed / 0 failed / 10 skipped. Nothing committed or
deployed. Dev servers running on 8001 and 3005.

Done so far: R0, R1+R2, R4, e2e green, R5, R6 (reports 73–78). **Next:** R3 (design system) or R10 first content types
(Testimonials, Services pricing, /links) behind switches.

---

# HANDOFF: Phase R5 (home page builder) — COMPLETED WITH WARNINGS (17 Dec 2026)

Report: `report/77-phase-r5-home-page-builder/README.md`. Studio ▸ Site ▸ Home page: show/hide, order, titles, intros,
counts, featured/newest, layout presets; 4 new blocks (Services, Skills, Certifications, Gallery) off by default.
Migration 0044 (additive) applied to the dev database; no layout saved, so the site is the launch page (0 pixels changed).
Backend 292 OK, unit 235, e2e 171 passed / 0 failed / 10 skipped. Nothing committed or deployed. Dev servers running
on 8001 and 3005. If dev styles look stale: stop dev, delete frontend/.next/dev, restart (report 77 §6).

**Next per roadmap:** R3 (design system) or R6 (site text, simple pages); new sections (Testimonials, Services pricing,
/links) behind feature toggles with R10.

---

# HANDOFF: e2e suite fully green — COMPLETED (17 Dec 2026)

Report: `report/76-e2e-suite-green/README.md`. The 4 pre-existing Playwright failures were outdated tests (the editor now
returns to the list after saving; an inexact link match; an llms check that depended on test order). Tests only; full
suite 169 passed / 0 failed / 10 skipped. Nothing committed or deployed.

**Next per roadmap:** R5 (home page builder) and R3 (design system: Radix + shadcn-style components, tokens only).
Disposable test PostgreSQL and the scratchpad e2e copy must be recreated (recipe: report 73 §3).

---

# HANDOFF: Phase R4 (header, footer, navigation builder) — COMPLETED WITH WARNINGS (16 Dec 2026)

Report: `report/75-phase-r4-header-footer-navigation/README.md`. Studio ▸ Site ▸ Header & footer (rename/move/hide menu
links, More menu, custom links, header button, availability, footer CTA band, local time, note, Back to top). New
header (monogram, icon search with Ctrl+K, More menu, mobile sheet with Close and social icons) and footer (Explore /
Resources columns, icons, Back to top). Migration 0043 (additive) applied to the dev database. Backend 285 OK, unit 234,
e2e 165 passed / 10 skipped / 4 pre-existing failures. Nothing committed or deployed.

Done in order: R0 (report 73), R1 + R2 (report 74), R4 (report 75). **Next per roadmap:** fix the 4 pre-existing Studio
e2e failures, then R3 (design system) and R5 (home page builder); new sections arrive behind feature toggles (off by
default) with R10. Dev servers are not running (they stopped when the session restarted).

---

# HANDOFF: Phases R1 + R2 (theme + social icons) — COMPLETED WITH WARNINGS (16 Dec 2026)

Report: `report/74-phase-r1-r2-theme-and-social-icons/README.md`. Studio ▸ Site ▸ Appearance (presets Original/Terracotta/
Ocean/Forest, colours, fonts, visitor dark mode, contrast-gated publish, history); Profile ▸ Social profiles (platform
picker with icons, handle → URL, placements). Footer and contact page show icon buttons. Migration 0042 (additive)
applied to the dev database (owner confirmed dev-only). Backend 276 OK, unit 228, e2e 162 passed / 10 skipped / 4
pre-existing failures. Nothing committed or deployed. **Next: R4** (header, footer and navigation builder).

---

# HANDOFF: Phase R0 (fix first) — COMPLETED WITH WARNINGS (16 Dec 2026)

Report: `report/73-phase-r0-fix-first/README.md`. Owner decisions: `report/72-ui-ux-redesign-proposal/15-implementation-roadmap.md`
§"Owner decisions". Career API 140 → 12 queries (/experience loads), gallery lightbox fixed, author display name, empty
groups and "Dates withheld" hidden, insights thumbnail layout fixed. Backend 260 OK, unit 216, e2e 158 passed / 10 skipped
/ 4 failed (pre-existing, from uncommitted Studio changes; see report §5). Nothing committed or deployed.

**Next: R1 + R2, then R4.** Blocked only on the owner's answer in report 73 §7: which database may receive the additive
migrations (the `backend/.env` database is a remote Supabase instance whose role, dev or live, is not confirmed).
Disposable test PostgreSQL recipe: report 73 §3 / report 70/11 (initdb in the scratchpad, port 55432).

---

# HANDOFF: UI/UX redesign proposal — COMPLETED (16 Dec 2026)

Report folder: `report/72-ui-ux-redesign-proposal/` (README + 15 files + before screenshots). Analysis and proposals only:
no code, migration or data changed. Next step: owner answers the decisions in `15-implementation-roadmap.md`, then
start phase R0 (fix the career endpoint N+1 that makes /experience time out, and the always-visible gallery lightbox).

---

# HANDOFF: Skills grouped by first letter — COMPLETED (15 Dec 2026)

Latest report: `report/70-current-state-audit/24-technologies-are-skills.md` (section "Skills grouped under their first
letter"). Studio skill lists (picker, Skills tab, case-study Categories) show A–Z letter headings. Verified: tsc, eslint,
unit 214, Playwright 161 passed / 10 skipped. Nothing committed; restart `npm run dev` to see it.

---

# HANDOFF: Studio identity editing and two-day sign-in — COMPLETED (11 Dec 2026)

Latest report: `report/70-current-state-audit/19-studio-identity-edit-and-session.md`.
Previous task (prefill + real delete): `report/70-current-state-audit/18-studio-prefill-and-delete.md`.

## What changed

- **Identity section edit 400 fixed.** The Profile editor sent the fixed `kind` on PATCH; the backend rejects it
  (`Profile and kind cannot be changed.`). PATCH now sends only editable fields, the Type selector is create-only, and
  the e2e fixture mirrors the backend rule. Experience saves also stop resending `profile`.
- **Sign-in lasts two days.** `ADMIN_SESSION_DAYS` default 2; refresh token capped at the session expiry; access token
  60 minutes with the `admin_access` cookie aligned to 60 minutes; `admin_refresh` cookie 2 days. Concurrent refreshes
  in a page share one request so a double refresh cannot be treated as replay and revoke the session. Variables are in
  `backend/.env.example` and `docs/environment.md`.

## Verified

- Backend suite 242 tests OK (throwaway PostgreSQL on `127.0.0.1:55432`), `check`, `makemigrations --check`.
- `tsc --noEmit`, `npm run lint`, `vitest run` (189 tests), `gen:api:check` with the backend venv interpreter.
- Not run: Playwright e2e (needs the dev server stopped) and any browser click-through.

## State

Nothing was committed, pushed or deployed. Both dev servers must be restarted to load the settings and frontend
changes. Existing sessions keep their old expiry; sign in again for the two-day window.

Optional follow-ups: run `SKIP_BACKEND_WAIT=1 npm run build:e2e && npx playwright test` after stopping `npm run dev`;
rotate the GitHub token embedded in the git remote URL (not done here, per policy).
