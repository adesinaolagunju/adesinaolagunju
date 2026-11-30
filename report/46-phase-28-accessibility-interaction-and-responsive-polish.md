# Phase 28 — Accessibility, interaction and responsive polish

**Status: COMPLETE. Gate: PASS for Phase 28; inherited Phase 24B and Phase 25 gates remain open.**

## Scope

- Backend: measured public read-path query counts, replaced measured N+1 taxonomy/profile lookups with visibility-preserving `select_related`/`Prefetch(..., to_attr=...)`, and added query-budget/visibility regressions. Reviewed pagination and error semantics without changing client-visible contracts.
- Frontend: audited every public and Studio route at 360, 390, 768, 1024 and 1440 px; refined focus/hover/pressed states, typography and spacing, dark-mode status colours, touch targets, dialog focus handling, error/loading landmarks, route titles and image cropping.
- Verification: axe-core 4.14.1 over representative light, dark and reduced-motion views; manual keyboard checks for skip links, mobile menus and three public dialogs; isolated Django checks/tests/migration consistency; npm lint, TypeScript check and production build; headless Chrome screenshots and CWV-like observations.
- Constraints: isolated SQLite fixture data under `/tmp/opencode`, synthetic media names, intercepted placeholder image bytes, and a synthetic administrator session. No production data, credentials, live email, deploy or destructive command was used.
- Inherited gates remain open: Phase 24B durable signed invalidation and Phase 25 import/editorial approval lifecycle are not closed by this phase.

## Files changed or added

### Backend

- `backend/core/gallery_views.py`: public gallery detail/list and taxonomy queries now use `select_related` and public-filtered `Prefetch(..., to_attr=...)`; serializers read the prefetched values while preserving private-taxonomy redaction.
- `backend/core/article_views.py` and `backend/core/article_serializers.py`: public article list/detail/writing reads share a visibility-preserving queryset and prefetch category, tag and reference relations with fixed query counts.
- `backend/core/content_views.py` and `backend/core/serializers.py`: public profile lists/details prefetch published settings and social links; `site_navigation()` reuses the prefetched data.
- `backend/tests/test_performance.py` (new): four query-budget/visibility tests for gallery list, article reads, public writing and profile lists.

### Frontend

- `frontend/scripts/capture-accessibility.mjs` (new): isolated Django + Next.js production + headless Chrome/CDP harness for axe, route/viewport audits, keyboard/dialog checks, dark/reduced-motion checks, screenshots and CWV-like observations. It recycles CDP targets to avoid stale socket timeouts.
- `frontend/app/globals.css`: dark-aware danger/warning/info tokens; 44 px minimums for wordmarks, mobile summaries, rich-text toolbar controls and primary interactive controls; desktop header navigation wrapping to prevent wide-viewport overflow; hover/active/pressed transitions; reduced-motion transform overrides; `4 / 3` cropped gallery tiles.
- `frontend/app/error.tsx`, `frontend/app/not-found.tsx`, `frontend/app/(admin)/admin/error.tsx`, `frontend/app/(admin)/loading.tsx`: consistent skip-target IDs, `tabIndex={-1}`, focus on error-boundary mount, button-level error actions, and a valid single `main` landmark with a screen-reader heading in the loading fallback.
- `frontend/app/(admin)/admin/page.tsx`, `frontend/app/(admin)/admin/preview/[id]/page.tsx`, `frontend/app/(public)/gallery/page.tsx`, `frontend/app/(public)/gallery/[slug]/page.tsx`: explicit main landmarks/focus targets; the sign-in help text now uses a dark-aware muted token instead of a fixed grey.
- `frontend/app/(public)/articles/category/[slug]/page.tsx` and `frontend/app/(public)/articles/tag/[slug]/page.tsx`: descriptive, slug-derived metadata titles instead of generic placeholders.
- Studio route pages under `frontend/app/(admin)/admin/...`: per-route metadata for server pages and `useDocumentTitle` for client pages, supporting Next.js' built-in route announcer without adding a duplicate live region.
- `frontend/components/shared/use-document-title.ts` (new): small client hook that sets descriptive Studio document titles after navigation.
- `frontend/components/public/navigation.tsx`: theme toggle exposes synchronized `aria-pressed` state and a stable accessible label; mobile summary accessible names now include its visible `Menu` text.
- `frontend/components/public/gallery-grid.tsx`: lightbox has a labelled dialog, Escape `close`, focus restoration to the tile that opened it, arrow/touch navigation, and 44 px actions.
- `frontend/components/public/portfolio-grid.tsx` and `frontend/components/public/portfolio-pages.tsx`: card links derive their accessible name from visible content, heading levels move from `h3` to `h2` under the page `h1`, and metric evidence notes now sit inside the corresponding `<dd>`.
- `frontend/components/public/certificate-gallery.tsx`, `frontend/components/public/search-dialog.tsx`: retained labelled dialogs, focus containment and Escape restoration; certified by the harness.
- `frontend/components/admin/studio-shell.tsx`: skip link, mobile-menu Escape handling, 44 px controls, a valid single `main#studio-content` focus target in the session-check fallback, and a screen-reader heading.
- `frontend/components/admin/portfolio-editor.tsx`, `frontend/components/admin/writing-editor.tsx`, and `frontend/app/(admin)/admin/(studio)/profiles/[id]/identity/page.tsx`: loading states keep one landmark and a heading; move-up/down labels include their visible text.
- `frontend/components/admin/rich-text-editor.tsx`: toolbar accessible names include the visible glyph or label (`H2`, `H3`, `UL`, `OL`, `</>`, `Tasks`).
- `frontend/components/admin/media-library.tsx`: media picker and filter buttons use the shared 44 px button style.
- `frontend/components/admin/confirmation-dialog.tsx`: `useId()` title, Escape close, focus restoration and consistent `ds-dialog` styling.
- `frontend/components/admin/newsletter-shared.tsx`: confirm dialog and detail drawer restore focus to the trigger; initial focus moved from destructive confirm to Cancel.
- `frontend/components/design-system/interactive.tsx`: example dialog uses `ds-dialog`, `useId()` label, Escape close and focus restoration.
- `frontend/components/public/shell.tsx`: public skip link and header structure retained; no custom duplicate route announcer was added after checking installed Next.js accessibility guidance.
- `report/assets/phase-28/*.png` and `report/assets/phase-28/accessibility-results.json`: isolated browser evidence.

### Documentation and report

- `report/46-phase-28-accessibility-interaction-and-responsive-polish.md` (this report).

## Migration and dependencies

- No Django migration was added or changed in Phase 28. `makemigrations --check --dry-run` returned `No changes detected`.
- No Python or npm dependency version was changed. The harness uses the already installed `axe-core` 4.14.1 and system Google Chrome.
- Environment variable **names** only (no values): `SECRET_KEY`, `DATABASE_URL`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `ISOLATED_DB_PATH`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `DEBUG`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `ANALYTICS_INGEST_SECRET`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_CLOUD_NAME`, `SITE_PROFILE_SLUG`, `PHASE28_BASELINE`, `PHASE28_SCREENSHOT_DIR`, and `PHASE28_RESULTS_PATH`.

## API and routes

- Public read paths measured: `GET /api/v1/public/gallery`, `/api/v1/public/gallery/{slug}`, `/api/v1/public/articles`, `/api/v1/public/articles/{slug}`, `/api/v1/public/writing`, `/api/v1/public/homepage` and `/api/v1/public/profiles`. No response shape, status code or pagination contract was changed.
- `GET /api/v1/public/articles` keeps `page_size` bounded to 1–50 with `400 Invalid page size.`; invalid pages return `400 Invalid page.`; public detail misses return 404 through `get_object_or_404`.
- Public gallery year filtering still rejects invalid years with `400 Invalid year.`; Studio mutation validation/conflict semantics were not changed.
- Pagination remains intentionally mixed: article/public/profile endpoints return DRF-style `count/results`, article listing returns `count/page/pages`, search and analytics use fixed page sizes, and Studio lists vary between `count`, `filtered_count` and `page_size`. Harmonising these would be a breaking API change and is left for a dedicated phase.
- Browser audit covered 34 public route paths and 25 Studio route paths at 360, 390, 768, 1024 and 1440 px: 295 route/viewport combinations, plus three dark/reduced-motion audits and representative screenshots (298 recorded route states). Dynamic routes used synthetic slugs/IDs (`fixture-project`, `fixture-article`, `fixture-photo`, `engineering`, `fixture`, profile `1`, article `1`).
- Client-side route announcements rely on Next.js' built-in announcer; unique and descriptive titles were added where generic metadata was found. No duplicate custom live region was retained.

## Backend performance review

Query counts were measured with `CaptureQueriesContext` in an isolated test database containing 20 synthetic gallery entries, 20 articles and a 20-profile list fixture. They are regression guards, not production latency guarantees.

| Endpoint (20 synthetic results where applicable) | Baseline queries | After Phase 28 | Change |
| --- | ---: | ---: | ---: |
| `GET /api/v1/public/gallery` | 65 | 8 | −57 |
| `GET /api/v1/public/gallery/photo-1` | 6 | 6 | unchanged |
| `GET /api/v1/public/articles` | 24 | 9 | −15 |
| `GET /api/v1/public/articles/article-1` | 14 | 10 | −4 |
| `GET /api/v1/public/writing` | 61 | 24 | −37 |
| `GET /api/v1/public/homepage` | 11 | 11 | unchanged |

- The regressions assert ceilings of 10 (gallery list), 12 (article list/detail), 28 (public writing) and 8 (profile list) queries. Visibility tests confirm that private albums, tags and article tags remain redacted through prefetched attributes.
- No new database index was added. The measured wins came from bounded prefetching; no measurement justified an index-only change, and adding indexes without production slow-query evidence would risk write-cost and storage regressions.
- Wall-clock production latency was not benchmarked. Public reads remain request-time `no-store`; shared caching remains disabled because Phase 24B durable invalidation is incomplete.

## Accessibility, interaction and responsive review

- Viewport audit: no horizontal overflow was detected on any audited route/width combination, and every public route/viewport had exactly one `main h1`. Studio routes use the shared `main#studio-content` landmark.
- Touch targets: primary buttons, inputs, navigation links, summaries, gallery dialog actions, portfolio chips, newsletter segmented controls/pagination, certificate links, media-library buttons, sidebar collapse and rich-text toolbar controls use at least 44 px where applicable. The raw scan counted 3,987 interactive elements below 44 px; 100 were in the scoped primary-control set across 31 route/viewport states, mainly native 13 px checkboxes inside larger associated labels and compact inline text actions (Edit/Archive/move controls). No axe target-size violation was reported.
- States: empty states remain explicit text/`role="status"`; loading boundaries use `role="status"`; error boundaries use `role="alert"`, visible retry/home actions and a focused main landmark. Fixed error messages avoid rendering upstream URLs or digests.
- Hover/focus/pressed: global `:focus-visible`, button/nav/chip/dialog transitions and active states were retained and extended; no animation blocks access to content.
- Reduced motion: global `prefers-reduced-motion` overrides neutralize transform-based hover/press effects and animation. The dark/reduced audit confirmed `prefers-color-scheme: dark`, `prefers-reduced-motion: reduce`, and a representative transition duration of `0.00001s`.
- Dark mode: hard-coded newsletter/status colours were replaced by tokens with dark variants. Computed WCAG contrast ratios for representative pairs: light body `13.79:1`, light muted `7.23:1`, light link on surface `8.27:1`, dark body `16.99:1`, dark muted on surface-muted `8.15:1`, dark danger `6.64:1`, dark warning `8.74:1`, dark info `10.33:1`, and dark danger-button text `8.42:1`. All listed pairs meet or exceed WCAG AA 4.5:1 for normal text.
- Images: gallery tiles use `aspect-ratio: 4 / 3` with `object-fit: cover`; detail images use `object-fit: contain`; withheld covers remain explicit text/`aria-label`. CMS-supplied alt text continues to be passed through; no synthetic placeholder text was published as content.
- axe-core: 62 scans across 298 recorded route states (including dark/reduced views) returned **0 violations**, 30 incomplete reviews and at least 25 passing rules per scan. No remaining contrast, landmark, heading-order, accessible-name, definition-list or overflow finding was reported by axe 4.14.1 with the WCAG 2.0/2.1/2.2 AA and best-practice rule sets.
- Manual keyboard: first Tab focused the public skip link (`Skip to content`); the mobile menu opened with Enter and closed with Escape; gallery, certificate and search dialogs each opened with focus inside, an accessible label, Escape close and focus restored to the triggering control. All ten recorded keyboard assertions passed.
- Dark/reduced/CWV-like observations: the representative homepage run recorded LCP `288 ms`, CLS `0`, INP `16 ms`, DOM content loaded `311 ms` and `9,210` transferred bytes. These are single headless fixture observations, not field CWV or a Lighthouse certification.
- Browser console/runtime errors: no unexpected console errors or failed script/style loads were recorded; the harness `browserErrors` array was empty. External image requests were intercepted with a synthetic 1×1 PNG.

## Security review

| Area | Phase 28 posture | Residual risk / owner action |
| --- | --- | --- |
| Data isolation | Fixture database was a disposable SQLite file under `/tmp/opencode`; production `backend/db.sqlite3` was not touched. | Clean up `/tmp/opencode` fixture files when no longer needed. |
| Injection/XSS | All backend changes use Django ORM and serializer getters; frontend changes use React escaping and existing sanitized rich text. | Continue reviewing new providers/scripts against the static CSP. |
| Authorization | Prefetches are filtered by the same publication/visibility managers used before optimization; no public endpoint gained private fields. | Re-run visibility regressions after future queryset changes. |
| Caching/privacy | Public reads remain `no-store`; no shared cache was enabled. Aggregate-only analytics remain unchanged. | Keep shared caching disabled until Phase 24B durable invalidation is completed. |
| Browser storage | No `localStorage`, `sessionStorage`, `indexedDB` or `document.cookie` usage was introduced; the only repository match is the test assertion in `frontend/scripts/capture-security.mjs`. | Retain the storage assertion in security smoke tests. |
| External content | Harness image requests were limited to `res.cloudinary.com/test-cloud` and `/_next/image` and fulfilled with a 1×1 placeholder. | Review CSP origins before adding new media or embed providers. |
| Secrets | Only environment variable names appear in this report and harness source; all values used for checks were synthetic. | Never place internal secrets in `NEXT_PUBLIC_` variables. |

## Evidence

Commands were run from the repository root unless noted. `DATABASE_URL` was unset for isolated backend commands; synthetic secret names/values were used only in disposable processes. Frontend commands were run from `frontend/`. Long synthetic secrets are represented by names rather than values below.

```text
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py \
  makemigrations --check --dry-run
No changes detected

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 198 tests in 35.848s
OK (skipped=4)
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py \
  test tests.test_performance --verbosity 2
Ran 4 tests in 0.739s
OK
System check identified no issues (0 silenced).

env -u PYTHON_DOTENV_DISABLED DJANGO_SETTINGS_MODULE=config.settings DEBUG=False \
  DATABASE_URL=<synthetic-postgres-url> SECRET_KEY=<synthetic-key> JWT_SIGNING_KEY=<synthetic-key> \
  INTERNAL_AUTH_SECRET=<synthetic-key> ANALYTICS_INGEST_SECRET=<synthetic-key> \
  ALLOWED_HOSTS=example.test backend/venv/bin/python backend/manage.py check --deploy
System check identified some issues:
WARNINGS:
?: (security.W021) You have not set the SECURE_HSTS_PRELOAD setting to True. Without this, your site cannot be submitted to the browser preload list.
System check identified 1 issue (0 silenced).

git diff --check
(no output)

npm run lint
> frontend@0.1.0 lint
> eslint
(no output)

npm run typecheck
> frontend@0.1.0 typecheck
> tsc --noEmit --incremental false
(no output)

CLOUDINARY_CLOUD_NAME=test-cloud NEXT_PUBLIC_SITE_URL=http://127.0.0.1:14131 npm run build
✓ Compiled successfully in 1010ms
  Finished TypeScript in 8.1s ...
✓ Generating static pages using 3 workers (77/77) in 2.2s

node --check scripts/capture-accessibility.mjs
(no output)

PHASE28_SCREENSHOT_DIR=report/assets/phase-28 \
PHASE28_RESULTS_PATH=report/assets/phase-28/accessibility-results.json \
node scripts/capture-accessibility.mjs
axe routes=298 violations=0 overflows=0 smallTargets=3987
keyboard={"darkReducedMotion":{"dark":true,"reduced":true,"transition":0.00001},"skipLink":{"focused":true,"text":"Skip to content"},"mobileMenuOpen":true,"mobileMenuClosed":true,"galleryDialog":{"open":true,"focusInside":true,"labelled":true},"galleryEscape":{"closed":true,"focusRestored":true},"certificateDialog":{"open":true,"focusInside":true,"labelled":true},"certificateEscape":{"closed":true,"focusRestored":true},"searchDialog":{"open":true,"focusInside":true,"labelled":true},"searchEscape":{"closed":true,"focusRestored":true}}
performance={"home":{"lcpMs":288,"cls":0,"inpMs":16,"domContentLoadedMs":311,"transferSize":9210}} results=report/assets/phase-28/accessibility-results.json
browserErrors=[]
```

Harness failures encountered and resolved:

1. The first baseline run timed out on `Page.navigate` after roughly 175 route/viewport combinations because a single CDP target was reused too long. The harness now recycles targets between route groups, retries a failed navigation once with a fresh target, and uses a 45-second CDP timeout.
2. Two final runs completed all route audits and screenshots but failed at `Focus target missing: .gallery-tile button`. `next.config.ts` derives the public media cloud name from `CLOUDINARY_CLOUD_NAME` at build time; setting only `NEXT_PUBLIC_MEDIA_CLOUD_NAME` was overwritten with an empty value, so client-side media URL validation suppressed every lightbox trigger. The final build command above sets `CLOUDINARY_CLOUD_NAME` before `next build`; the first corrected build started from a removed `.next` directory. The harness itself also sets both names for its server processes.
3. A final run failed at `Browser condition not met: document.querySelector('dialog[open]') !== null`. The harness now waits for Next.js' built-in route announcer before keyboard checks and sends Enter with CDP text fields, so native `<summary>` and `<button>` activation occurs reliably.
4. Four pre-existing PostgreSQL-only Django tests are skipped in the isolated SQLite suite and are not claimed as passed.

Resolved audit findings from intermediate runs included: a 748 px desktop header overflow fixed by wrapping the desktop navigation; mobile-menu and toolbar accessible names that omitted visible text; a card-link name mismatch; a skipped heading level; an invalid `<dl>` structure; duplicate or invalid `main`/`role="status"` landmarks in Studio loading states; and one dark-mode fixed grey with 2.27:1 contrast replaced by a dark-aware token. The final harness run reported zero violations and zero overflows.

Checks not run: real-device screen-reader certification, Lighthouse field/CrUX data, production load testing, production database latency benchmarking, and deployment verification. CWV-like numbers below are single-session headless observations, not guarantees or field data.

## Screenshots

Captured with headless Chrome against the isolated fixture backend, synthetic session cookie and disposable browser profile. No production content or credentials appear.

- `report/assets/phase-28/home-390.png` — homepage at the narrow audit width.
- `report/assets/phase-28/home-1440.png` — homepage at desktop width.
- `report/assets/phase-28/gallery-390.png` — gallery tiles and filters at mobile width.
- `report/assets/phase-28/gallery-1440.png` — gallery grid at desktop width.
- `report/assets/phase-28/article-390.png` — article reading layout at mobile width.
- `report/assets/phase-28/portfolio-768.png` — portfolio detail at tablet width.
- `report/assets/phase-28/studio-dashboard-390.png` — Studio dashboard at mobile width.
- `report/assets/phase-28/studio-dashboard-1440.png` — Studio dashboard at desktop width.
- `report/assets/phase-28/studio-newsletter-768.png` — newsletter settings at tablet width.
- `report/assets/phase-28/home-dark-reduced-390.png` — dark theme with reduced motion.

Temporary servers and browser profiles were stopped by the harness after capture.

## Owner actions and limitations

1. Confirm the target WCAG AA and CWV thresholds in real browsers and field conditions; the headless fixture results are advisory and not a certification.
2. Review the remaining native `window.confirm` calls in Studio. They are browser-accessible but visually inconsistent with the shared `ConfirmationDialog`; replacing them wholesale was outside this phase's risk budget.
3. Harmonise pagination, filtering and error response shapes in a dedicated API phase with versioning/client review.
4. Complete Phase 24B durable signed invalidation before enabling shared public caching, and complete Phase 25 import/editorial approval lifecycle before treating those gates as closed.
5. Keep `SECURE_HSTS_PRELOAD` off until all intended subdomains are confirmed; the inherited deploy warning remains.
6. Do not treat 44 px as a WCAG 2.2 AA requirement: it is the enhanced target used here; the normative minimum is smaller. Inline text links and compact metadata may remain below 44 px without failing the applied axe rules.
7. No production restore, deploy, live email, credential rotation, provider change or production-data mutation was performed.

## Rollback

With authorization, remove the Phase 28 files listed above, revert the modified frontend and backend files to their pre-phase state, and remove `report/assets/phase-28/`. No migration needs reversing. Preserve all other uncommitted phase work, credentials, Git configuration, and `backend/db.sqlite3`; no commits, pushes or deploys were made by this phase.

## Gate

**PASS — Phase 28 only.** All Phase 28 checks that were run passed: Django system check, isolated suite (`198 OK`, 4 pre-existing skips), focused performance suite (`4 OK`), migration consistency, `check --deploy` with only the inherited HSTS preload warning, `git diff --check`, lint, TypeScript check, production build (77/77 pages), harness syntax check and the final isolated accessibility/keyboard/responsive run (`0` axe violations, `0` overflows, all keyboard assertions passed, empty browser error list).

This gate does **not** close the inherited Phase 24B durable invalidation or Phase 25 import/editorial approval lifecycle items, does not certify WCAG or field CWV compliance, and does not authorize deployment or production-data changes.
