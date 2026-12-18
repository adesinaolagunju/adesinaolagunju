# 82 — Brief for the next working session

- **Written:** 18 December 2026, at the end of the session that finished R10 (report 81).
- **Purpose:** everything a new session needs to pick up the work without the old conversation. Read this first, then
  follow "Where to start".

---

## 1. The project in one paragraph

A personal-brand site (Django REST backend in `backend/`, Next.js 16 App Router frontend in `frontend/`, Studio admin
at `/admin`) is being turned into a polished, no-code-configurable brand platform. The plan is
`report/72-ui-ux-redesign-proposal/` (start with `15-implementation-roadmap.md`, which has the phase table and the
owner's decisions). The owner wants standard, high-quality work, not rushed.

## 2. Rules (read before doing anything)

- `AGENTS.md` (root): read `DEVELOPMENT_POLICY.md`, nested `AGENTS.md` files and prior reports before a phase.
- `frontend/AGENTS.md`: this Next.js version has breaking changes; read the relevant guide in
  `frontend/node_modules/next/dist/docs/` before writing Next.js code. It also asks for a Next.js feedback pass before
  the final answer (see that file).
- **Per phase:** a numbered report in `report/NN-phase-…/README.md` (status, what was built, tests with counts,
  before/after screenshots in `assets/`, warnings, owner actions) and a new entry **prepended** to `HANDOFF.md`.
  Latest format to copy: `report/81-phase-r10c-speaking-and-library/README.md`.
- **Never without explicit approval:** commit, push, deploy, change production data, or run a destructive migration.
- The site must keep working at the end of every phase. New public sections go behind a switch in Studio ▸ Site ▸
  Features (`backend/core/features.py`), **off by default**, so the owner's site does not change until they choose.
- `backend/.env` points at a **development-only** Supabase database (owner confirmed). Additive migrations may be
  applied there after the tests pass. Never apply anything destructive.

### Owner decisions (16 Dec 2026, from the roadmap)
1. The current brand is the default preset, "Original"; nothing changes unless the owner picks another preset.
2. Dark mode: a visitor toggle, default light, remembered; every preset must pass contrast in light **and** dark.
3. Keep page labels and URLs (`/experience`, `/initiatives`); labels can be renamed in the Studio.
4. New sections behind switches, off by default.
5. One site per install.
6. UI library: Radix with shadcn-style components, styled **only with theme tokens** (no raw hex values).
7. Prices optional: "From ₦… / $…" or "Contact for a quote".

## 3. Where things stand

| Phase | Status | Report |
|---|---|---|
| R0 Fix first | Done | 73 |
| R1 + R2 Theme engine, social icons | Done | 74 |
| R4 Header, footer, navigation | Done | 75 |
| (e2e suite fixed to green) | Done | 76 |
| R5 Home page builder | Done | 77 |
| R6 Site text and simple pages (Now, Uses, Press) | Done | 78 |
| R10 part 1: Features switches, Testimonials, Service prices, /links | Done | 79 |
| R10 part 2: Stats band, How I work, FAQ, Awards, Languages | Done | 80 |
| R10 part 3: Speaking page, Library | Done, with a dev-only warning | 81 |
| **R3** Design system | **Not started** | — |
| **R7** Page redesigns | **Not started** | — |
| **R8** Studio shell v2 | **Not started** | — |
| **R9** Studio editors v2 | **Not started** | — |
| **R11** No-code productisation | **Not started** (only "feature toggles" exists, from R10) | — |
| **R12** Polish and launch | **Not started** | — |

**Git:** branch `main`. Commit `cb7c6b9` ("restructuring in progress", 17 Dec) contains R0 through R10 part 2.
**Uncommitted:** R10 part 3 (about 40 files: migration 0048, the speaking/library code and tests, report 81, this
report, `HANDOFF.md`). Ask the owner before committing.

**Database:** dev database migrated up to `0048_speaking_topics_books_quotes`. Production needs 0042–0048 at deploy time
(all additive). Nothing has been deployed.

**Last verified (18 Dec 2026):** backend 309 tests OK; frontend `tsc` and lint clean; unit 257 passed; Playwright e2e
183 passed, 0 failed, 10 skipped.

**Dev servers** (the owner usually runs them): backend `python manage.py runserver` on **8001**, frontend
`npx next dev -p 3005`. Do not stop or restart them unless asked. The owner's other projects (AiCE, ports 3001–3004,
8000) also run on this machine; never touch those.

## 4. What remains (in the suggested order)

1. **R3: Design system** (roadmap size L). `components/ui/*` on Radix + tokens: buttons, cards, DeviceFrame, Lightbox,
   Carousel, CommandPalette, prose styles; the **visitor dark-mode toggle** (decision 2, every preset contrast-checked
   in dark); reduced motion; a CI lint that fails on raw hex colours. Keep the "Original" look pixel-stable unless a
   change is intended and reported.
2. **R7: Page redesigns** (L, needs R3). About (chapter cards, visual timeline, values icons); Experience/résumé (print
   view, grouped roles, logos, **awards and languages in the résumé PDF**, promised in report 80); Work and case
   studies (facts bar, metrics, gallery); Services; Insights and articles (covers, share, author); Initiatives;
   Gallery; Contact (channel cards, chips, booking). Optional: Speaking/Library home blocks (report 81 §4).
3. **R8: Studio shell v2** (L, needs R3). Icon sidebar with groups, top bar (save state, preview, view site,
   notifications, avatar menu), command palette, Dashboard v2 (profile strength, needs-attention, stats), shared list
   pattern, Studio dark mode, mobile drawer.
4. **R9: Studio editors v2** (L, needs R8). Two-column editor with live preview, autosaved drafts, organisation merge,
   skills board, bulk certificate and gallery upload, timeline editor, publish-with-children.
5. **R11: No-code productisation** (L). `is_primary` profile, domain/URL and notification settings, setup wizard,
   JSON Resume and LinkedIn-export import, full export, in-app help.
6. **R12: Polish and launch** (M). Lighthouse and axe on every preset in light and dark, visual regression screenshots,
   performance budget, the before/after report, owner sign-off.

**Leftovers to fit in along the way:**
- **Series** (articles grouped into a series) was in the R10 list and was not built.
- **Share (OG) images** still use fixed brand colours, not the theme (report 74 §6).
- **Soft 404s:** for anonymous visitors, switched-off pages and unknown articles/case studies are 200 + noindex instead
  of a real 404 (report 79 §4). Planned for R12.
- **Dev-only blank page:** on `next dev`, switched-off pages (`/library`, `/now`, `/links`) render blank instead of
  "Page not found"; the production build is correct (report 81 §4).
- **Redirect table:** deliberately deferred in R6; add it with the first feature that can change a page address.

## 5. Where to start

Ask the owner which phase to do next (R3 is the natural next step: R7 and R8 both depend on it), and whether to commit
R10 part 3 first. Then:
1. Read `DEVELOPMENT_POLICY.md`, `HANDOFF.md` (top entries), this brief, the roadmap, and the proposal chapters for the
   chosen phase in `report/72-ui-ux-redesign-proposal/`.
2. Read the report of the phase it builds on (for R3: reports 74 and 75 for tokens and the theme engine).
3. Write a short plan, build, test, capture screenshots, write the report (number 83 onwards), prepend `HANDOFF.md`.

## 6. Code map (what lives where)

| Area | Files |
|---|---|
| Theme engine, presets, contrast | `backend/core/theme.py`, `theme_views.py` (report 74); `frontend/lib/theme-tokens.ts`, `lib/public-theme.ts` |
| Switches | `backend/core/features.py` (FEATURES), `features_views.py` (public extras, speaking, library endpoints); Studio `frontend/components/admin/site/features-page.tsx` |
| Short ordered lists (stats, FAQ, awards, topics, books…) | model base `_ListItem` in `backend/core/models.py`; admin via `backend/core/influences_views.py` (MODELS, PUBLIC_FIELDS, IMAGE_FIELDS); Studio `frontend/components/admin/more/simple-list-editor.tsx` + `TabbedListsPage` in `more-content-page.tsx` |
| Site wording | `backend/core/site_text.py` and `frontend/lib/site-copy.ts` (a parity test keeps them equal) |
| Header/footer/navigation | `backend/core/chrome.py`, `frontend/lib/site-chrome.ts`, `components/public/shell.tsx`, `navigation.tsx` |
| Home builder | `backend/core/home_layout.py`, `frontend/components/public/homepage.tsx` |
| Public pages | `frontend/app/(public)/…`, `frontend/components/public/…`; CSS in `frontend/app/globals.css` |
| Studio routes, sidebar, allowlist | `frontend/app/(admin)/admin/(studio)/…`, `components/admin/studio-shell.tsx`, `lib/studio-allowlist.ts` |
| Old-URL redirects | `frontend/next.config.ts` (`/speaking` is no longer there; the page redirects itself while off) |
| API types | `frontend/lib/schema.generated.ts` (regenerate with `gen:api`, below) |
| E2E fixture backend | `frontend/tests/e2e/fixture-backend.mjs`; helpers `tests/e2e/helpers/studio.ts` (`signIn`, `studioFetch`, `expectHiddenPage`, `expectSpeakingRedirect`) |

Real profile slug: `ade123`. E2E fixture slug: `fixture` (profile id 1, "Fixture author").

## 7. How to test (commands that work)

Use the session scratchpad for everything temporary; `$S` below means that directory.

**Backend** (disposable PostgreSQL 18; never the dev database):
```sh
/usr/lib/postgresql/18/bin/initdb -D $S/pg -U dbtest -A trust
/usr/lib/postgresql/18/bin/pg_ctl -D $S/pg -o "-p 55432 -k '' -c listen_addresses=127.0.0.1" -l $S/pg.log start
cd backend
export PYTHON_DOTENV_DISABLED=1 SECRET_KEY=test-only-synthetic-key-0123456789abcdef \
  DATABASE_URL=postgresql://dbtest@127.0.0.1:55432/r10 POSTGRES_TEST_URL=postgresql://dbtest@127.0.0.1:55432/r10 \
  TEST_DATABASE_NAME=test_r10
venv/bin/python manage.py test --settings=config.test_settings --noinput
venv/bin/python manage.py makemigrations --check --dry-run --settings=config.test_settings
```
**API types** (same environment variables): `cd frontend && BACKEND_PYTHON=../backend/venv/bin/python npm run gen:api`

**Frontend:** `npx tsc --noEmit`, `npm run lint`, `npx vitest run` (in `frontend/`).

**E2E** (from a copy, so the owner's dev server and `.next` are untouched):
```sh
mkdir -p $S/fe && cd frontend
tar --exclude=./node_modules --exclude=./.next --exclude=./test-results --exclude=./playwright-report -cf - . | tar -xf - -C $S/fe
cp -a node_modules $S/fe/ && ls $S/fe/node_modules/next/package.json   # must exist
cd $S/fe && SKIP_BACKEND_WAIT=1 npm run build:e2e && CI=1 npx playwright test
```
Run the build and test in the **background** (together they take 10+ minutes). After editing a file, copy it into
`$S/fe` and rebuild. Changes to `fixture-backend.mjs` alone need no rebuild.

## 8. Gotchas learned the hard way

- **Ports 14200–14203** are the e2e servers. A leftover process there (for example from a killed run) makes Playwright
  refuse to start ("already used"). Check with `ss -ltnp | grep 1420`, and only kill processes whose working directory
  is a scratchpad `fe` copy.
- **The e2e build type-checks test files too**, including temporary capture specs.
- **Studio writes must be sequential:** each write fetches a CSRF token, and parallel writes overwrite each other's.
- **Turbopack dev cache corruption:** after the dev server is killed abruptly, it may print "FATAL: An unexpected
  Turbopack error … task is missing in memory or persistent storage" on every request. Fix: stop dev, move
  `frontend/.next/dev` aside, restart. A broken copy from 18 Dec is at `frontend/.next/dev-broken-20261218-0906`
  (about 520 MB; the owner may delete it).
- **Next.js config redirects run before pages.** A permanent redirect in `next.config.ts` silently hid the new
  `/speaking` page (report 81 §4). Before adding a page, check that no old redirect covers its address.
- **CSS in `globals.css` is unlayered, so it beats Tailwind utilities.** A `margin: 0` there cancels `mt-8` on the
  same element (report 81 §4).
- **Full-page screenshots:** scroll the page first so lazy images load; the Next.js dev "N" button appears in dev
  captures (mask it when comparing pixels).
- **Image viewer caches by file name:** copy a screenshot under a new name before viewing it again.
- **Screenshots for reports:** "your site" captures come from the owner's dev servers (read-only GETs); sample content
  comes from a temporary capture spec run against the e2e fixture (prefix files `sample-`). Keep temporary specs out of
  the repo.
- **Commands with `pkill -f` patterns** can match the shell running them; check by PID instead.
