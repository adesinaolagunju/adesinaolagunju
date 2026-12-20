# START HERE (new session): read `report/82-next-session-brief/README.md`, then reports 97 (R12 part 2, launch — the latest), 96 (R12 part 1), 93–95 (R11), 90–92 (R9), 88–89 (R8) and 84–87 (R3, R7)

The brief has the rules, test commands and gotchas; its phase table is behind: **the whole redesign roadmap (report
72) is built: R3 and R7–R12.** What's left is the owner's sign-off and, when they choose, the push and the launch
checklist in report 97 §5. Nothing is pushed (production runs R10 part 3 code, database at migration 0048).

---

# HANDOFF: Phase R12 part 2 (launch: theme-coloured share images and icons, "not found" tests, rehearsal on real content, launch checklist) — COMPLETED (20 Dec 2026)

Report: `report/97-phase-r12b-launch/README.md`. No migration.
- **Share images, icons, manifest** follow the published theme: `lib/brand-colours.ts` `brandColours()` (light
  primary / on_primary / highlight / bg, Original fallback). `OgCard` needs a `colours` prop. The six files left
  `ALLOWED_FILES` in `scripts/check-colours.mjs`.
- **Soft 404s kept** (owner's choice): Cache Components send the 200 before a request-time `notFound()`; pages get
  `noindex`. No `proxy.ts`. Switched-off `/speaking` redirects to `/initiatives#speaking` (R10).
- **Rehearsal on a copy of production** (owner-approved): `pg_dump` (read-only) → local `rehearsal` DB → `migrate`
  (only 0049 pending; `ade123` became primary) → local backend with throwaway secrets and no mail/upload keys → new
  frontend build → `assets/after/` (12 pages × 1440/390, matching report 72's `assets/before/`). The copy, dump and
  env files were deleted afterwards. Found `/about` 219 px too wide on phones: fixed in `globals.css`
  (`.about-layout` `minmax(0, 1fr)`, `.about-aside` `min-width: 0`).
- **New spec** `launch-r12.spec.ts` (3 tests): missing pages; images follow a newly published preset; no sideways
  scroll at 320 px.
- `work-and-photos.test.tsx` R9 Ctrl+S test: 30 s timeout (5.03 s once under load).

Results: backend 363 OK; unit 358; e2e 268 passed, 0 failed, 24 skipped (292; run alone, 11.4 min). tsc, lint, lint:colours clean.

Gotchas:
- Running backend/unit tests during the e2e run makes it take ~20 min and causes click timeouts. Run e2e alone.
- A local backend with `DEBUG=False` redirects HTTP to HTTPS (`SECURE_SSL_REDIRECT`); use `DEBUG=True` for local
  rehearsals.
- Several unrelated `next-server` processes (other Next versions) run on this laptop. Don't kill them.

---

# HANDOFF: Phase R12 part 1 (quality gates: every preset in light and dark, performance budget, visual comparison) — COMPLETED WITH WARNINGS (20 Dec 2026)

Report: `report/96-phase-r12a-quality-gates/README.md`. No migration.
- **Theme engine:** `core/theme.py` `readable()`; links and muted text also reach 4.5:1 on `surface_muted` (two new
  `CONTRAST_RULES`). The axe matrix found 4.0:1 in dark mode for Terracotta/Ocean/Forest. Original is unchanged.
  `.home-work-image` uses `--color-surface-muted`.
- **Fixture presets:** `python manage.py export_theme_presets > ../frontend/tests/e2e/theme-presets.json` (all 4
  presets, real tokens); `backend/tests/test_quality_r12.py` fails when the file is stale.
- **New e2e specs:**
  - `quality-matrix-r12` (48 scans by default; `QUALITY_MATRIX=full` gives 168; `QUALITY_REPORT=<dir>`);
  - `performance-budget-r12` (bytes per first visit; `BUDGET_MEASURE=1`);
  - `visual-r12` (`VISUAL=1`; 14 references in `visual-r12.spec.ts-snapshots/`, made on this laptop).
  - `lighthouse.mjs` has a new `--out <dir>` option.
- **Lighthouse:** A11y, best practices and SEO are 100. Performance is 65–79; TBT is 1.6–2.5 s with real throttling,
  from hydration. The owner chose **"measure first"** (report 96 §6.1): no trimming until real-visitor data exists.

Results: backend 363 OK; unit 358; e2e 266 passed, 0 failed, 24 skipped (290). tsc, lint, lint:colours,
makemigrations and gen:api:check clean.

Gotchas:
- `pgrep -f`/`pkill -f` with a pattern that also appears in the shell's own command kills that shell. List the PIDs
  with `ps -eo pid,args | grep ...` first, then kill them.
- Lighthouse 13 has no `largest-contentful-paint-element` details. Use a PerformanceObserver in Playwright to find the
  LCP element.
- To run Lighthouse locally, start the fixture (`E2E_BACKEND_PORT=14201 node tests/e2e/fixture-backend.mjs`),
  `node tests/e2e/image-host.mjs`, and `npm run start -- -p 14200` with `FIXTURE_ENV` from `tests/e2e/fixture-env.mjs`.

---

# HANDOFF: Phase R11 part 3 (setup wizard, in-app help, résumé file name) — COMPLETED WITH WARNINGS (20 Dec 2026)

Report: `report/95-phase-r11c-setup-wizard/README.md`. No migration. New optional backend env `SETUP_TOKEN` (32+ chars).
- **Backend:** `core/setup_views.py`: internal `GET admin/setup/status`, `POST admin/setup/check`, `POST admin/setup/complete`.
  Open only with no superuser AND no profile; token compared by digest; `SetupThrottle` 10/min; `complete` re-checks
  inside `pg_advisory_xact_lock`; field errors returned as `{error, fields}` (bypassing `core/validation.py`).
  `career_views.resume_filename()` names the PDF after the profile.
- **Frontend:** `lib/setup.ts`, `app/api/setup/[action]/route.ts`, `lib/setup-wizard.ts`,
  `components/admin/setup/setup-wizard.tsx`, `app/(admin)/admin/setup/page.tsx`; the sign-in page links to setup when
  open. Help: `lib/studio-help.ts` (one entry per `STUDIO_NAV` href; a unit test enforces it) and
  `components/admin/studio-help.tsx` beside the top-bar title. `lib/public-fetch.ts` `pdfFilename()`.
- **Fixture:** `state.setup` (closed by default; `POST /__fixture/setup {state}`), token
  `fixture-setup-token-0123456789abcdefghij`; the PDF is "Fixture-author-Resume.pdf".

Results: backend 360 OK; unit 358; e2e 255 passed, 0 failed, 10 skipped (265 incl. 1 capture spec). tsc, lint,
lint:colours, makemigrations and gen:api:check clean.

Gotchas:
- `test_ci_permissions` counts 79 mutation endpoints.
- Capture spec for report 95: `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r11c.spec.ts` (scratch copy only).

---

# HANDOFF: Phase R11 part 2 (primary profile, Settings › Site, profile delete, message address) — COMPLETED WITH WARNINGS (20 Dec 2026)

Report: `report/94-phase-r11b-site-settings/README.md`. **Migration 0049** (not applied to any real database).
- **Backend:**
  - `core/site_profile.py`: `public_site_profile()` (the primary profile while published, never another; one query)
    and `primary_profile()` (the Studio's). All former `SiteProfile.public.first()` calls use it;
  - `core/site_admin_views.py`: `GET public/primary-profile`; owner-only `GET admin/site`,
    `POST admin/site/profiles/<id>/primary`, `DELETE admin/site/profiles/<id>` (typed slug, never the primary,
    deleted in rounds because of PROTECT links), `PATCH admin/site/delivery`;
  - `contact_views.notification_receiver()`;
  - `/admin/profiles` lists the primary profile first (every Studio screen uses `results[0]`).
- **Frontend:**
  - `lib/site-profile.ts` (`siteProfile()`: SITE_PROFILE_SLUG wins, else the primary profile) is used by every
    public loader that needs the slug;
  - `lib/site-admin.ts`, `components/admin/site-panel.tsx`, the Settings tab `?tab=site`;
  - routes `app/api/studio/site/**`.
- **Fixture:** `state.otherProfiles` (a "debug-1" profile) and `state.delivery`, seen only by Settings › Site.

Results: backend 348 OK; unit 349; e2e 250 passed, 0 failed, 10 skipped (all 260 tests). tsc, lint, lint:colours,
makemigrations and gen:api:check are clean.

Gotchas:
- `test_ci_permissions` counts 77 mutation endpoints.
- `pkill -f "playwright test"` also kills the shell that runs it (its own command line matches). Kill by PID instead.
- After a reboot `/tmp/opencode` is empty. Rebuild PostgreSQL with `apt-get download postgresql-18
  postgresql-client-18 libpq5` and `dpkg -x` into `/tmp/opencode/pgdeb/root`, then `initdb -U dbtest --auth=trust`
  and `createdb`. Recreate the e2e copy with rsync, including `node_modules`.

---

# HANDOFF: Phase R11 part 1 (import from LinkedIn and JSON Resume, export everything) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/93-phase-r11a-import-export/README.md`. No migration.
- **Backend:** `core/portability.py` (reading, checking, `apply_items`, `export_everything`, `export_json_resume`)
  and `core/portability_views.py`. Four owner-only endpoints, excluded from the schema:
  `POST admin/import/preview` (multipart, writes nothing), `POST admin/import/apply` (atomic, drafts only),
  `GET admin/export?profile=&messages=1`, `GET admin/export/json-resume?profile=`.
  - Import errors are returned as `{"error": message}` with a 400, bypassing `core/validation.py`, which would hide
    them. Only messages written in `portability.py` go out this way.
  - A new model must be added to the export or to `EXPORT_EXCLUDED` (`test_every_model_is_either_exported_or_deliberately_left_out`).
- **Proxy:** `app/api/studio/import/preview|apply` and `app/api/studio/export` (`kind=all|resume`).
- **Frontend:** `lib/portability.ts`, `components/admin/import-export-panel.tsx`, Settings tab `?tab=data`.
- **Fixture:** a fixed preview for any `.json` upload (anything else gets the "No LinkedIn files" error); apply makes
  jobs and languages; both downloads return a `Content-Disposition`.

Results: backend 340 OK; unit 341; e2e 256 passed, 0 failed, 10 skipped. tsc, lint, lint:colours and gen:api:check are clean.

Gotchas:
- `tests/test_ci_permissions.py` now counts 74 mutation endpoints.
- The disposable PostgreSQL port 55432 is inside Linux's outgoing-port range. If `pg_ctl start` says "Address already
  in use" with nothing listening, an old connection is in TIME-WAIT: wait a minute and start again.
- In e2e, `getByRole("status")` also matches the toast, and `getByRole("alert")` matches Next's route announcer.
  Scope them to a region.
- Capture spec: `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r11a.spec.ts` (phone shots: scroll with
  `mouse.wheel`; full-page and element shots repeat the sticky header).


# HANDOFF: Phase R9 part 3 (timeline editor, bulk certificates, batch photo details, draft recovery, publish with topic) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/92-phase-r9c-studio-tools/README.md`. No migration and no new endpoint.
- **Backend:** `core/home_views.py` orders the home journey milestones by date (undated last), as `identity_views.py`
  does. Test in `tests/test_home_layout.py`.
- **Frontend:**
  - `lib/timeline.ts` (order, date wording, `yearBetween`) and `TimelineView` in `components/admin/profile-page.tsx`
    (only for the `timeline` section; the other identity sections keep the plain list);
  - `components/admin/experience/credential-bulk-upload.tsx`: per row `uploadImage`, then `resolveOrganisation`
    (now exported from `experience-editor.tsx`), then a draft credential with `media_asset_id`;
  - `BatchDefaults` in `components/admin/gallery/photos-tab.tsx`;
  - `lib/draft-recovery.ts`: `useDraftRecovery(key, value, savedJson, dirty, revision)`, localStorage keys
    `studio:draft:<editor>:<id>`, 14-day expiry. Wired into `work-editor.tsx` only;
  - `insights-editor.tsx` publishes a draft topic before the article; `articleChecks` has a `topic_draft` input.
- **Fixture:** new identity sections keep their dates; `GET /api/v1/admin/gallery/albums` returns `state.albums`.
  Identity admin routes need `Authorization: Bearer fixture-access` when seeding from a spec (career routes do not).

Results: backend 329 OK; unit 336; e2e 252 passed, 0 failed, 10 skipped (after a clean re-run; the first was cut short by a suspend). New spec `studio-tools-r9c.spec.ts` (5 tests).
tsc, lint, lint:colours and gen:api:check are clean.

Gotchas:
- `userEvent.upload` drops files that do not match the input's `accept`; use `userEvent.setup({ applyAccept: false })`
  to test the component's own file check.
- `DateWithPrecision` labels its number input with the field label ("Date"), and the select "<label> precision".
- Capture spec: `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r9c.spec.ts`.


# HANDOFF: Phase R9 part 2 (organisation merge, skills board, grouped jobs) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/91-phase-r9b-experience-tools/README.md`.
- **Backend:** `core/career_tools_views.py` (new). Both endpoints are owner-only and excluded from the schema; there
  is no migration. Their routes come before the generic `career/<resource>` routes in `core/urls.py`.
  - `GET /api/v1/admin/career/usage?profile=` returns the usage counts for organisations and skills.
  - `POST /api/v1/admin/career/organizations/merge` takes `{profile, keep: {id, revision}, merge: [{id, revision}]}`.
    It is atomic and checks every revision. It moves jobs, education and credentials, bumps their revisions, fills
    the kept one's website and description, publishes the kept one if a merged one was public, and deletes the
    merged ones.
- **Proxy:** `career-usage` is in `COLLECTIONS`; the merge goes through `app/api/studio/career/merge-organizations`.
- **Frontend:**
  - `lib/career-tools.ts`: duplicate keys and groups, usage wording, the keep suggestion;
  - `components/admin/experience/organisations-tab.tsx`;
  - `components/admin/experience/skills-board.tsx`: native drag and drop, plus the ⋯ › Move to menu;
  - Experience now has five tabs. Jobs are grouped by organisation (`groupEntries`) with "+ Add another role here".
    Skills default to the board (`studio:skills-view`); List is the old A–Z view.

Results: backend 328 OK; unit 326; e2e 246 passed, 0 failed, 10 skipped. The new spec `experience-tools-r9.spec.ts`
has 3 tests, including a real drag and axe on three tabs in light and dark; tsc, lint, lint:colours and gen:api:check are clean.

Gotchas:
- `tests/test_ci_permissions.py` counts the admin mutation endpoints (now 72). A new write endpoint means updating
  that number.
- Unit tests for the Skills list must click "List" first: the board is the default.
- The fixture has no single-skill GET. Read `/api/studio/career-skills?profile=1` and find the id.
- Capture spec: `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r9b.spec.ts`.


# HANDOFF: Phase R9 part 1 (editor side panel, live preview, Ctrl+S) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/90-phase-r9a-editor-side-panel/README.md`.
- `EditorShell` takes an optional `panel` prop (`{ details, previewSrc, previewVersion }`). Without it, the old
  layout is unchanged. With it, `EditorColumns` (`components/admin/ui/editor-panel.tsx`) shows:
  - the form on the left;
  - a sticky panel on the right with Details and Preview tabs. The tab is stored in `studio:editor-panel` and the
    preview width in `studio:preview-width`.
- **Ctrl/Cmd+S** calls `actions.keySave` (save, keep the status, stay on the page). Without `keySave`, it presses
  Save draft or Update.
- **Details:** the cards in `components/admin/ui/side-panel.tsx`. The checks are pure functions in
  `lib/editor-checks.ts`.
- **Preview** is an iframe of `/admin/embed/work/[id]` or `/admin/embed/insights/[id]`:
  - server pages outside the Studio layout, reading the admin preview endpoints with the session (`lib/admin-preview.ts`);
  - rendered with the public `CaseStudyView` / `ArticleView`, split out of the public pages;
  - only `/admin/embed/*` may be framed (`next.config.ts`, the later headers rule wins).
- **Bug fixed:** Studio sections were saved as drafts with no way to publish them. Now each section has a "Show … on
  the page" switch, new sections start on, and the Checks offer "Show all sections on the page".
- **Backend, read-only:** `AdminPreviewProjectSerializer` applies the public child-visibility rules and adds the
  meta, type and classification fields. No migration; the schema is unchanged.
- Adopted by the Work and Insights editors only.

Results: backend 323 OK; unit 315; e2e 241 passed, 0 failed, 10 skipped. The new spec `studio-editors-r9.spec.ts`
has 5 tests, and axe is clean on both editors in light and dark; tsc, lint, lint:colours and gen:api:check are clean.

Gotchas:
- The R8 axe test and the R9 axe test need `test.setTimeout(90_000)`: 14 axe runs no longer fit in 30 s.
- Unit tests that render the editors see the side panel: query it with
  `getByRole("complementary", { name: "Details and preview" })`.
- Capture spec: `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r9.spec.ts` (`CAPTURE_OUT=/tmp/opencode/r9`).


# HANDOFF: Phase R8 part 2 (shared Studio list) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/89-phase-r8b-studio-lists/README.md`.
- `components/admin/ui/list-view.tsx` was upgraded in place; the old props still work. It now has:
  - status chips with counts, using what the owner sees (Live, Scheduled, Draft, Archived);
  - search over the title and the meta line;
  - optional `filters`;
  - three sorts;
  - a Cards / Table switch, remembered per `storageKey`;
  - thumbnails and a ★ for featured items;
  - a ⋯ menu per item (Edit, View on site, the list's actions);
  - a sticky bulk bar;
  - an empty state with `where` and `icon`.
- It also exports `StudioPageHeader`. The pure helpers are in `lib/list-view.ts`.
- **Adopted by:** Work (covers, Category and Featured filters, Feature/Unfeature), Insights (covers, Topic filter),
  Services (Category filter) and Testimonials (photo, Featured filter).
- No backend change.

Results: unit 300; e2e 234 passed, 0 failed, 10 skipped (2 of the passes are the scratch-only capture spec); axe is
clean on 7 Studio pages in light and dark; tsc, lint and lint:colours are clean. The backend is unchanged (321 OK).

Gotchas:
- **`next build` can reuse stale CSS from `.next/cache/turbopack`.** It happened in two builds in a row this session, in the scratch
  copy. If a CSS change does not appear in `.next/static/chunks/*.css`, delete that folder and build again.
- Specs that click the fixture project by name must reset the fixture first: `portfolio-edit` renames it.
- The capture spec is `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r8b.spec.ts`.

---

# HANDOFF: Phase R8 part 1 (Studio shell v2, dark mode, Dashboard v2) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/88-phase-r8-studio-shell-v2/README.md`.
- **Sidebar:** grouped (Content / Publish / Site), with an icon per screen, collapsible to icons; the state is
  remembered. Every address is unchanged.
- **Top bar:** where you are, save state, View site, a notifications popover, a Studio theme menu (Light / Dark /
  Same as device) and an account menu (with Sign out and Sign out everywhere).
- **Command palette:** Ctrl K / ⌘K.
- **Phone:** a drawer, plus a bottom bar (Home · Inbox · New · Search · More).
- **Studio dark mode** is scoped to `.studio-theme[data-studio-mode]`. The dark tokens are inside the tokens block in
  `globals.css`. Dialogs and menus render inside the Studio through `PortalHost`.
- **Dashboard v2:** profile strength (11 weighted checks with fix links), the last 7 days, every Needs-attention
  reason, Quick create and content counts. It is fed by the new read-only `GET /api/v1/admin/dashboard`
  (`backend/core/dashboard_views.py`; excluded from the schema; no migration).
- **Colours:** all 67 Studio palette classes now use tokens, and `lint:colours` is now strict for the Studio too.
- **New building blocks:**
  - `components/admin/studio-nav.ts` (the map and the palette matching);
  - `lib/studio-mode.ts`;
  - `components/ui/menu.tsx` (Menu and Popover);
  - `useStudioDirty()` in `editor-shell.tsx`.

Results: backend 321 OK; unit 291; e2e 227 passed, 0 failed, 10 skipped (2 of the passes are the scratch-only
capture spec). tsc, lint, lint:colours and gen:api:check are clean, and makemigrations reports no changes.

Gotchas:
- The top-bar save state is deliberately not a live region, because editors announce their own state.
- The top bar has a "Notifications, N new" button. In e2e, look up other "Notifications" buttons with
  `exact: true`.
- The reboot cleared `/tmp`. PostgreSQL and the scratch copy were rebuilt with the recipe below. The capture spec
  is `/tmp/opencode/r3/fe/tests/e2e/specs/zz-capture-r8.spec.ts` (`CAPTURE_OUT`).

---

# HANDOFF: Phase R7 (page redesigns) — COMPLETED WITH WARNINGS (19 Dec 2026)

Three parts, three reports:
- **85** About and Experience. Experience has roles grouped by organisation, skill counts, featured skills, Print and
  Copy link, and a print stylesheet. About has quick facts, chapter cards with "Continue reading", a timeline with
  date bubbles, mission and vision cards, value tiles, and a mobile contents row. **The résumé PDF now lists awards
  and languages** (backend `career_views.pdf_from_career(data, extras)`). Site text has 9 new keys.
- **86** Work, case studies and Services. Work has category chips, a Technology menu, Grid/List and device-frame
  cards. Case studies have a facts bar, "On this page", results cards, a screenshot carousel with lightbox, previous
  and next, and a closing band. Services has cards with a ✓ checklist and numbered steps.
- **87** Insights, articles, Initiatives, Gallery and Contact. Insights has a featured card, topic chips, "More
  filters" and generated covers. Articles have share links (plain links), a byline avatar and an author card with
  social icons. Initiatives have impact cards; Gallery has album chips; Contact has the form in a card with the
  channels beside it. **87 unused CSS rules were removed.**

Shared page styles are the `.r7-*` classes in `globals.css` (hero, sticky contents bar, chips, timeline). The pure
helpers are in `lib/profile-pages.ts` and `lib/portfolio-view.ts`. No migration.

Results: backend 314 OK; unit 285; e2e 217 passed, 0 failed, 14 skipped (the extra skips are scratch-only capture
specs). tsc, lint and lint:colours are clean.

Also fixed: an R3 regression where a cut reduced-motion rule was dropped by the CSS optimiser. A unit test now fails
on dangling selector lists. Watch the `next build` log for "warning while optimizing generated CSS".

Gotchas:
- Chromium inserts a space before visually hidden text in accessible names, so write hidden suffixes as " for X" or
  " about X", not ": X".
- A page with two "Discuss your project" links needs scoped locators.
- The e2e fixture now has a second current role, a skill group and two project screenshots.

Not done (deliberate, see the reports' Decisions): new fields such as chapter years, pull quotes, organisation logos,
project status and team size, form budget and timeline; enquiry-type chips; a booking embed; Site-text keys for the
case-study band.

---

# HANDOFF: Phase R3 (design system) — COMPLETED WITH WARNINGS (19 Dec 2026)

Report: `report/84-phase-r3-design-system/README.md`. Shared components in `frontend/components/ui/` (Radix + cmdk,
theme tokens only, `@layer components`): Button, IconButton (label required), Tooltip, Badge/Chip, Card, Field/Input/
TextArea/Select/Checkbox/Switch, Dialog/Sheet, Tabs, Callout/EmptyState/Skeleton, Container/Section, DeviceFrame,
Lightbox, Carousel, CommandPalette, motion hooks, ThemeRoot (overlays render inside `.site-theme` so they are themed).
Backend theme gained derived `danger/success/warning` tokens (contrast-checked, no migration). Adopted: search palette,
gallery Lightbox, certificate dialog, mobile menu sheet, theme toggle. Studio page `/admin/design-system` (linked from
Appearance). `npm run lint:colours` guards raw hex (CI step NOT added: owner declined the workflow edit). Light mode
0 pixels changed on 14 pages × 2 sizes; dark mode fixes unreadable code blocks. Backend 313 OK, unit 277, e2e 199 passed
/ 0 failed / 12 skipped. Nothing committed or deployed.

Gotchas added: Radix only returns focus to its own Trigger (use `useReturnFocus`, built into the ui dialogs); a Radix
tooltip opens on Tab/hover, not on a scripted `.focus()`; streamed pages briefly keep a hidden copy of content outside
`<main>`, so scope e2e text checks to `#main-content`. On this machine PostgreSQL 18 binaries come from
`apt-get download postgresql-18 postgresql-client-18 libpq5` + `dpkg -x` into `/tmp/opencode/pgdeb` (cleared on reboot;
set LD_LIBRARY_PATH to its `usr/lib/x86_64-linux-gnu`).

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
