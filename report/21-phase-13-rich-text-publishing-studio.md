# Phase 13 — Rich-text publishing studio

**Status: IMPLEMENTED — VERIFICATION PENDING.** The Phase 12 raw Tiptap JSON editor was replaced with a responsive WYSIWYG publishing studio. Draft/preview/publish/archive/restore/autosave workflows, version-conflict handling, transactional media references and scheduled publication without a worker are implemented. All isolated Django, migration, schema, BFF, lint, typecheck, production-build, browser-fixture and dependency-audit checks pass. Live PostgreSQL, real Cloudinary delivery, owner content and human accessibility/device review remain pending.

**Gate: PASS for implementation and isolated verification; BLOCKED for production acceptance** until the owner confirms a safe migration target, supplies and explicitly approves real editorial content, configures real media delivery and completes the outstanding platform/accessibility checks.

## Scope

- Added a Tiptap 3 WYSIWYG editor to `/admin/writing/new` and `/admin/writing/<id>` with a responsive toolbar, H1–H3, bold/italic/underline/strike/inline code, bullet/ordered/task lists, blockquotes, code blocks, dividers, tables, links, media-library image and attachment pickers, captions, allowlisted YouTube embeds, undo/redo, keyboard shortcuts and word count.
- Added explicit draft save, publish, autosave, saved preview, unsaved preview, revision list/restore and archive flows. Autosave is debounced; conflicts offer “use latest saved version” or explicit overwrite; offline failures keep the in-browser edit and offer retry.
- Added a publication checklist requiring title, slug, excerpt, category, body text and approval before publish; publish time and public cover are optional and reported separately.
- Extended the stable v1 Tiptap allowlist on the server with tables, images, captions, attachments, task lists, underline and a custom `youtubeVideo` node. No schema-version bump or model change was required.
- Canonicalised inline media URLs from registered, ready, public `MediaAsset` rows. Client-supplied `src`/`href` values are discarded; `MediaUsage` rows are synchronised in the same transaction as the article save.
- Added authenticated unsaved preview that validates and renders submitted JSON without persistence and returns `private, no-store`, `noindex, nofollow` and `no-referrer` headers.
- Kept scheduled visibility request-time based: `status='published'`, `approved=true` and a due `publish_at` are still required on every public read, with no background worker.
- Preserved Phase 12, Git configuration, credentials, `backend/db.sqlite3`, and all production data. No commits, pushes, deploys, live email or credential changes were made. No owner article, media, date, reference, SEO value or YouTube ID was invented; all fixtures are synthetic and isolated.

## Files changed

- Backend: `backend/core/rich_text.py`, `backend/core/article_services.py`, `backend/core/article_views.py`, `backend/core/article_serializers.py`, `backend/core/urls.py`, `backend/tests/test_writing.py`, `backend/tests/integration_auth.py`.
- Frontend editor and workflow: `frontend/components/admin/rich-text-editor.tsx` (new), `frontend/components/admin/writing-editor.tsx`, `frontend/components/admin/media-library.tsx`, `frontend/lib/writing.ts`, `frontend/lib/writing-editor-nodes.ts` (new), `frontend/lib/studio-writing-actions.ts` (new), `frontend/lib/studio-proxy.ts`, `frontend/app/globals.css`.
- Frontend BFF routes: new `frontend/app/api/studio/writing/articles/[id]/draft/route.ts`, `.../publish/route.ts`, `.../autosave/route.ts`, `.../revisions/route.ts` and `.../restore/route.ts`; `.../preview/route.ts` now supports saved `GET` and unsaved `POST`.
- Frontend verification and dependencies: `frontend/scripts/capture-articles.mjs`, `frontend/package.json`, `frontend/package-lock.json`. `frontend/lib/schema.generated.ts` was regenerated from the validated OpenAPI document; the protected workflow endpoints remain excluded from the public schema, so no new public type entries were required.
- Documentation and evidence: `docs/writing.md`, `docs/api.md`, this report and seven screenshots under `report/assets/phase-13/`.

## Migrations and dependencies

- No new model fields, migrations or database schema changes. `TIPTAP_SCHEMA_VERSION` remains `1`; the existing `core.0008_phase12_writing` migration is unchanged. `manage.py makemigrations --check --dry-run` reported `No changes detected`.
- No migration was applied to live PostgreSQL or to `backend/db.sqlite3`; isolated Django tests created and destroyed disposable SQLite databases.
- Added Tiptap `3.35.1` packages to `frontend/package.json`/`package-lock.json`: `@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-character-count`, `@tiptap/extension-image`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`, `@tiptap/extension-table`, `@tiptap/extension-table-cell`, `@tiptap/extension-table-header`, `@tiptap/extension-table-row`, `@tiptap/extension-task-item`, `@tiptap/extension-task-list`, `@tiptap/extension-underline` and `@tiptap/extension-youtube`. `@tiptap/extension-youtube` is used only for URL validation; rendering uses the custom safe `youtubeVideo` node.
- `npm install` added 61 packages, audited 459 and found 0 vulnerabilities. Final `npm audit --omit=dev --audit-level=low` also reported `found 0 vulnerabilities`.

## API and routes

Protected backend endpoints introduced or extended in this phase:

- `POST /api/v1/admin/writing/articles/<id>/draft`
- `POST /api/v1/admin/writing/articles/<id>/publish`
- `POST /api/v1/admin/writing/articles/<id>/autosave`
- `GET /api/v1/admin/writing/articles/<id>/preview` (saved, sanitised)
- `POST /api/v1/admin/writing/articles/<id>/preview` (unsaved, no persistence)
- `GET /api/v1/admin/writing/articles/<id>/revisions`
- `POST /api/v1/admin/writing/articles/<id>/restore`

Allowlisted same-origin BFF equivalents:

- `/api/studio/writing/articles/<id>/draft`
- `/api/studio/writing/articles/<id>/publish`
- `/api/studio/writing/articles/<id>/autosave`
- `/api/studio/writing/articles/<id>/preview` (`GET`/`POST`)
- `/api/studio/writing/articles/<id>/revisions`
- `/api/studio/writing/articles/<id>/restore`

All are superuser-authoritative on the backend. BFF mutations require exact Origin and CSRF checks, positive-integer IDs, `application/json`, a 65,536-byte body cap, generic errors and `private, no-store`. Preview privacy headers are forwarded.

Environment variable names only (no values are recorded here): `SECRET_KEY`, `DATABASE_URL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

## Security and privacy

- The stored document is canonical allowlisted Tiptap JSON. Raw client HTML is never accepted; server validation rejects unknown nodes, marks, attributes, invalid nesting, `iframe`, `script`, oversized text, excess depth and unsupported schema versions.
- Safe HTML is regenerated server-side from allowlisted tags with escaped text and escaped attributes. `<script>` payloads become visible escaped text; task lists, tables, captions, attachments and code blocks use bounded, constructed markup.
- Inline image and attachment URLs are regenerated from registered `ready`, `public` assets by `assetId`. Client-supplied URLs are ignored, so `javascript:`, credential-bearing and arbitrary-host values cannot enter stored content. `MediaUsage` updates are transactional with article saves and autosaves.
- YouTube content stores only an 11-character `videoId` matching a strict pattern. The editor renders a plain placeholder and public HTML uses `https://www.youtube-nocookie.com/embed/{video_id}`. Arbitrary iframes are never stored or emitted.
- Links are bounded HTTP(S) URLs with no whitespace, controls or credentials; rendered external links use `rel="noopener noreferrer"`. Reference URLs receive the same server validation.
- Unsaved preview validates submitted JSON without a database write, excludes private notes and private references, returns `private, no-store`, `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: no-referrer`, and is forwarded unchanged by the BFF.
- All mutating article actions require `expected_revision`; stale writes and slug conflicts return 409. Revision restore preserves the current publication status, approval and publish time, and creates a new audited revision rather than mutating history.
- Publication remains a read-time predicate. Future-dated, unapproved, archived and parent-unpublished articles stay 404 publicly without a worker.

## Verification evidence

All commands were run from the repository root unless a workdir is stated. Isolated commands used `config.test_settings`, `PYTHON_DOTENV_DISABLED=1`, a synthetic `SECRET_KEY` and disposable SQLite; the configured PostgreSQL database was not contacted.

- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py check` → `System check identified no issues (0 silenced).`
- From `backend/`: same environment with `manage.py makemigrations --check --dry-run` → `No changes detected`.
- From `backend/`: same environment with `manage.py test tests.test_writing --verbosity 1` → `Ran 10 tests in 1.548s` / `OK`.
- From `backend/`: same environment with `manage.py test tests --verbosity 1` → `Ran 68 tests in 9.350s` / `OK`. The suite covers the four new Phase 13 cases alongside all prior isolated tests; a disposable test database was created and destroyed.
- From `backend/`: same environment with `manage.py spectacular --validate --file /tmp/opencode/api-schema.json` → completed with no output, zero validation errors and zero warnings.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/api-schema.json -o lib/schema.generated.ts` → `openapi-typescript 7.13.0`, regenerated in approximately `215.1ms`.
- From `frontend/`: `npm run lint` → passed with no warnings or errors.
- From `frontend/`: `npm run typecheck` → passed with no TypeScript errors.
- From `frontend/`: `npm run build` → passed; 33 routes generated, including the six new article workflow BFF routes and the existing writing pages.
- From `frontend/`: `npm audit --omit=dev --audit-level=low` → `found 0 vulnerabilities`.
- From root: `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py` → passed: `BFF origin, CSRF, login, profile/settings/identity/career/portfolio/writing publication, confidential redaction, rich-text studio workflow (draft/autosave/publish/schedule/preview/revisions/restore), conflict, offline degradation, rich-text safety, PDF, import validation, mocked media and logout: passed.` The smoke verified draft creation, version conflict, future-dated draft isolation, rich workflow endpoints, soft archive and logout in a live BFF-to-Django process.
- From `frontend/`: `ARTICLE_SCREENSHOT_DIR=../report/assets/phase-13 node scripts/capture-articles.mjs` → `Writing routes, taxonomy, filters, draft isolation, escaped rich text, keyboard/autosave/conflict editor, private preview headers, sitemap, responsive overflow and seven fixture screenshots verified.` It drove real keyboard input, Mod+B formatting, debounced autosave persistence, conflict banner/resolution, unsaved-preview escaping, and checked no horizontal overflow at 1440px and 390px.

### Failures resolved during implementation

- The BFF integration fixture initially used a 32-character `public_id` containing a non-hex character, which correctly failed `public_url()` validation and caused draft creation to return 400. The isolated fixture now uses a valid hex `public_id`.
- The browser fixture initially mocked the old `/api/v1/admin/writing-categories` and `.../writing-tags` paths while the BFF proxies `/api/v1/admin/writing/categories` and `.../tags`. The fixture URLs were corrected, eliminating the unexpected 404s during autosave.
- At 390px the writing editor's nested grid initially used a fixed-width track and overflowed. The layout now uses `minmax(0, 1fr)` with zero-min-width children; the capture re-checks `document.documentElement.scrollWidth`.
- The preview check initially clicked before React had re-rendered after conflict resolution. The fixture now waits for the button to be present before clicking.

## UX evidence

All screenshots use isolated illustrative fixtures, never owner data or real media:

- [Public writing desktop](assets/phase-13/writing-desktop.png) — taxonomy landing, featured ordering and safe cover placeholder (1425×2457).
- [Public writing mobile](assets/phase-13/writing-mobile.png) — responsive taxonomy landing at 375px (375×2214).
- [Admin article list](assets/phase-13/writing-admin-list.png) — filters, status and article workflow entry points (1440×1000).
- [Admin editor desktop](assets/phase-13/writing-admin-editor.png) — metadata sidebar, checklist, revision history and editor (1425×3185).
- [Admin editor mobile](assets/phase-13/writing-admin-editor-mobile.png) — stacked responsive editor at 375px (375×4577).
- [Rich editor and unsaved preview](assets/phase-13/writing-admin-rich-editor.png) — toolbar, WYSIWYG body, word count, sanitised unsaved preview (1425×3280).
- [Version conflict state](assets/phase-13/writing-admin-conflict.png) — 409 conflict banner with explicit resolution choices (1425×3600).

## Owner actions and limitations

- No safe live PostgreSQL target was supplied, so no production migration or row-level concurrency test was run. `backend/db.sqlite3` was preserved untouched.
- Supply and explicitly approve real categories, tags, article metadata, body content, references, dates, media and publication times. Publish the parent profile and site settings; set a future `publish_at` only when scheduling is intended.
- Set the server-side `CLOUDINARY_CLOUD_NAME` and browser-visible `NEXT_PUBLIC_MEDIA_CLOUD_NAME` names. Inline images and attachments must be `ready` and `public` in the media library; private assets are rejected.
- Complete real Cloudinary delivery, screen-reader review and real-device keyboard/responsive review before production acceptance. The scripted browser test verifies keyboard formatting and overflow, not every assistive-technology interaction.
- Offline changes are kept in the current browser session only; there is no durable local queue. Closing or reloading the tab before reconnecting can lose unsaved work. Conflict resolution is explicit, not a three-way merge.
- Scheduled visibility is evaluated on each public read; no worker or cache purge was added. Public responses continue to use `no-store`.
- Public individual article reading pages remain Phase 14 scope; `/writing` is still a taxonomy landing and `/sitemap.xml` does not list article URLs.
- Restore requires the revision's category and tags to still exist with the same slugs; otherwise it rejects rather than inventing taxonomy.
- The pre-existing credential-exposure warning from earlier phases remains an owner-side warning. No credentials were rotated, revoked, recorded or reproduced.
- Deployment, live email and production-data changes were intentionally not performed.

## Rollback

Revert the listed source, documentation, generated types, package/lockfile, screenshot and report changes without touching credentials, Git configuration or unrelated phase work. No migration or live database rollback was required as executed. If dependencies must be removed, reverse the `frontend/package.json`/lockfile changes and reinstall; do not delete unrelated packages. Restoring the previous raw JSON textarea requires reverting `frontend/components/admin/writing-editor.tsx` and removing the new editor/nodes/routes. All work remains uncommitted.
