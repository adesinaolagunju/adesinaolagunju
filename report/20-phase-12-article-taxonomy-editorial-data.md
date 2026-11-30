# Phase 12 — Article taxonomy and editorial data

**Status: IMPLEMENTED — VERIFICATION PENDING.** Article, category, tag, revision and reference models; canonical Tiptap validation and server-derived output; publication-aware public endpoints; protected Studio APIs; admin list/create/edit screens; and a minimal public writing landing are implemented. All isolated Django, migration, schema, BFF, lint, typecheck, production-build and browser-fixture checks pass. Live PostgreSQL, real Cloudinary delivery, owner-supplied content and human accessibility/device review remain pending.

**Gate: PASS for implementation and isolated verification; BLOCKED for production acceptance** until the owner confirms a safe migration target, supplies and explicitly approves real editorial content, and completes the outstanding platform/accessibility checks.

## Scope

- Added `Article`, `Category`, `Tag`, `ArticleRevision` and `Reference` with titles, subtitles, excerpts, profile-scoped slugs, cover linkage, authorship, schema-versioned Tiptap JSON, SEO fields, featured ordering, private notes and explicit publication controls.
- Stored only canonical allowlisted Tiptap JSON. The server validates node types, nesting, attributes, marks, URLs and size limits, then derives safe HTML, plain text, reading time and unique heading IDs. Client-supplied HTML is never accepted.
- Added publication-aware public taxonomy, listing and article-detail endpoints with category/tag/search filters, featured ordering, safe media, safe references and draft isolation.
- Added superuser-only Studio list/create/detail/update/archive endpoints for articles, categories and tags, with optimistic revision checks, slug-conflict handling, audit events and immutable revision snapshots that preserve old slugs.
- Added allowlisted same-origin BFF routes for writing resources and preview, retaining exact Origin/CSRF checks, positive-integer IDs, bounded query keys/values and the existing 65,536-byte JSON body cap.
- Added `/admin/writing`, `/admin/writing/new` and `/admin/writing/<id>` with status/category/tag filters, search, four sort orders, pagination, archive confirmation, a metadata sidebar, revision-safe saves and a server-sanitized saved preview.
- Added minimal `/writing` public taxonomy landing with category/tag chips, search, featured ordering and safe cover rendering. Writing navigation appears only when an article is public; the existing publication-aware sitemap includes `/writing` when that navigation key is visible.
- Preserved the privacy-first publication lifecycle, `backend/requirements.txt`, `frontend/package.json`, Git configuration and `backend/db.sqlite3`. No commits, pushes, deploys, credential changes, live email or production-data changes were made.
- No owner article, category, tag, date, note, reference, SEO value or image was invented or seeded. All fixture content is synthetic and isolated.

## Files changed

- Backend: `backend/core/models.py`, `backend/core/content_views.py`, `backend/core/urls.py`, `backend/tests/integration_auth.py`; new `backend/core/rich_text.py`, `backend/core/article_services.py`, `backend/core/article_serializers.py`, `backend/core/article_views.py`, `backend/core/migrations/0008_phase12_writing.py` and `backend/tests/test_writing.py`.
- Frontend: `frontend/lib/schema.generated.ts`, `frontend/app/globals.css`, `frontend/components/admin/studio-shell.tsx`, `frontend/app/api/studio/[resource]/route.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`; new `frontend/lib/writing.ts`, `frontend/lib/public-writing.ts`, `frontend/components/admin/writing-list.tsx`, `frontend/components/admin/writing-editor.tsx`, `frontend/components/public/writing-pages.tsx`, `frontend/app/api/studio/writing/articles/[id]/preview/route.ts`, `frontend/app/(admin)/admin/(studio)/writing/page.tsx`, `frontend/app/(admin)/admin/(studio)/writing/new/page.tsx`, `frontend/app/(admin)/admin/(studio)/writing/[id]/page.tsx`, `frontend/app/(public)/writing/page.tsx` and `frontend/scripts/capture-articles.mjs`.
- Documentation/report: new `docs/writing.md` and `report/20-phase-12-article-taxonomy-editorial-data.md`; updated `docs/api.md`, `docs/admin-studio.md` and `docs/public-shell.md`; isolated fixture screenshots under `report/assets/phase-12/`.
- Dependencies: none added or removed. Existing `backend/venv` and `frontend/package.json` dependency managers were retained.

## Migrations, APIs and routes

- Migration `core.0008_phase12_writing` creates the five models, profile-scoped slug uniqueness for articles/categories/tags and unique `(article, revision)` constraint. It was generated with `makemigrations core --name phase12_writing`, applied only to disposable SQLite test databases, and was **not** applied to a live PostgreSQL database or to `backend/db.sqlite3`.
- Public: `GET /api/v1/public/writing` with optional `category`, `tag` and `search`; `GET /api/v1/public/writing/taxonomy`; `GET /api/v1/public/writing/<slug>`.
- Protected backend: `/api/v1/admin/writing/articles`, `/api/v1/admin/writing/articles/<id>`, `/api/v1/admin/writing/articles/<id>/preview`, `/api/v1/admin/writing/categories`, `/api/v1/admin/writing/categories/<id>`, `/api/v1/admin/writing/tags` and `/api/v1/admin/writing/tags/<id>`.
- Allowlisted same-origin BFF: `/api/studio/writing-articles`, `/api/studio/writing-categories`, `/api/studio/writing-tags`, their `/<id>` detail routes and `/api/studio/writing/articles/<id>/preview`.
- Pages: `/admin/writing`, `/admin/writing/new`, `/admin/writing/<id>`, minimal public `/writing` and publication-aware `/sitemap.xml`.
- Environment variable names only: `SECRET_KEY`, `DATABASE_URL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. No values are recorded here.

## Security and privacy

- Backend permissions remain authoritative: active superusers only for Studio operations; public views explicitly use no authentication plus `AllowAny`. Authenticated responses use `private, no-store`; public responses use `no-store`.
- Publication requires `status='published'`, `approved=true`, a due `publish_at`, and a published parent profile/site settings. Drafts, future-dated records and archived records return 404 publicly.
- Public serializers omit private notes, revision fields, unapproved references, private/failed media and taxonomy terms not used by public articles. Preview excludes private notes and private references even for administrators.
- Tiptap validation allowlists H1–H3, paragraphs, bullet/ordered lists, list items, blockquotes, code blocks, hard breaks and horizontal rules; bold, italic, strike, code and HTTP(S) links are the only marks. Unknown fields, invalid nesting, unsupported attributes, `javascript:` URLs, embedded credentials, oversized text and excess depth are rejected. Derived HTML uses allowlisted tags with escaped text and attributes.
- Reference and canonical URLs are bounded HTTP(S) URLs with no whitespace, controls or credentials. Links rendered from rich text use `target="_blank"` and `rel="noopener noreferrer"`.
- Published articles require a published category and published tags. A cover, when present, must be a `ready`, `public` `MediaAsset`; the relationship is registered in `MediaUsage`. Missing covers render an explicit placeholder.
- Mutations require `expected_revision` and return 409 on stale writes or slug conflicts. Audit events and revision snapshots preserve create/update/archive history, including old slugs. Archive is soft, not permanent deletion.
- BFF requests require exact Origin and CSRF checks for mutations, allowlisted resources/query keys, numeric ID validation, generic errors and the 65,536-byte JSON body cap.

## Verification evidence

All commands were run from the repository root unless a workdir is stated. Isolated commands used `config.test_settings`, `PYTHON_DOTENV_DISABLED=1`, a synthetic `SECRET_KEY` and disposable SQLite; no configured PostgreSQL database was contacted.

- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py check` → `System check identified no issues (0 silenced).`
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py makemigrations --check --dry-run` → `No changes detected`.
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py test tests --verbosity 2` → `Ran 64 tests in 18.215s` / `OK`. This includes six Phase 12 tests covering malicious JSON/HTML, invalid links, safe derived output, taxonomy/public filters, published timestamps, navigation, revisions, slug changes, draft isolation, admin filters/sort/pagination, permissions and cover media safety. Migration `core.0008_phase12_writing` applied successfully in the disposable SQLite test database.
- From `backend/`: `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key python3 manage.py spectacular --validate --file /tmp/opencode/api-schema.json` → completed with no output, zero validation errors and zero warnings.
- From `frontend/`: `npx openapi-typescript /tmp/opencode/api-schema.json -o lib/schema.generated.ts` → `openapi-typescript 7.13.0` regenerated the types in approximately 221 ms; `PublicWriting`, `PublicTaxonomy` and `public_writing_*` operations were present.
- From `frontend/`: `npm run lint` → passed with no warnings or errors.
- From `frontend/`: `npm run typecheck` → passed with no TypeScript errors.
- From `frontend/`: `npm run build` → passed; 33 routes generated, including `/admin/writing`, `/admin/writing/[id]`, `/admin/writing/new`, `/api/studio/writing/articles/[id]/preview` and `/writing`.
- From root: `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py` → passed: `BFF origin, CSRF, login, profile/settings/identity/career/portfolio/writing publication, confidential redaction, rich-text safety, PDF, import validation, private preview, mocked media and logout: passed.` The script created disposable categories/tags/articles, rejected missing CSRF and malicious JSON, verified public filters and escaped rich text, checked private-note exclusion publicly, changed a slug, previewed a saved article and archived it. Private notes remain present in the authenticated admin list by design.
- From `frontend/`: `ARTICLE_SCREENSHOT_DIR=../report/assets/phase-12 node scripts/capture-articles.mjs` → `Writing routes, taxonomy, filters, draft isolation, escaped rich text, sitemap, responsive overflow and five fixture screenshots verified.` It checked public category/tag/search filters, empty state, draft exclusion, escaped `<script>` text, detail API, sitemap inclusion and no horizontal overflow at 1440px and 390px.

## Failures resolved during implementation

- An initial admin category/tag filter using a slug produced `ValueError: Field 'id' expected a number but got 'history'.` It now matches safe numeric IDs or exact slugs.
- Publishing with a private cover initially returned 400 because validation inspected only the already-saved cover. Publication now validates the effective cover and allows it to be cleared or replaced.
- The integration assertion initially expected private notes to be absent from the admin list. The admin serializer intentionally includes them for authorized editors, so the assertion now verifies their presence there while public listing/detail and preview continue to exclude them.
- The browser fixture initially missed the `3 public articles` marker because React split interpolated text into separate nodes. The count is now computed as one string before rendering.
- Initial lint warnings for `window.location.assign()` and an unused helper were resolved by using `useRouter().push()` and removing the helper.

## Checks not run

- Live PostgreSQL migration, row-locking/concurrency verification and production-data checks: not run; no confirmed safe development target was supplied.
- Real Cloudinary upload/delivery: not run; tests use mocked media, synthetic URLs and locally intercepted image bytes only.
- Screen-reader review, keyboard-only testing beyond the scripted shell checks and real-device accessibility review: not run.
- The browser capture verifies rendered states and responsive overflow but does not click every editor control. CRUD, permissions, revision conflicts and publication behavior are covered by backend and BFF integration tests.
- Public individual article pages and a full Tiptap WYSIWYG studio are out of scope for this phase, so no such page/control was tested.
- Permanent deletion is intentionally unavailable, so no deletion check was run.
- Deployment, live email and credential rotation: not run by policy.

## UX evidence

All screenshots use isolated illustrative fixtures, never owner data: [writing desktop](assets/phase-12/writing-desktop.png), [writing mobile](assets/phase-12/writing-mobile.png), [admin article list](assets/phase-12/writing-admin-list.png), [admin editor desktop](assets/phase-12/writing-admin-editor.png) and [admin editor mobile](assets/phase-12/writing-admin-editor-mobile.png). The captures exercise the responsive grid, chips, withheld-cover placeholder, admin filters/sorting, metadata sidebar and Tiptap JSON editor.

## Owner actions and limitations

- Confirm a safe development PostgreSQL target before applying `core.0008_phase12_writing`; row-locking and production-concurrency behavior were not verified. Existing `backend/db.sqlite3` was preserved untouched.
- Supply and explicitly approve real categories, tags, article titles, subtitles, excerpts, slugs, body content, references, dates, media, SEO values, author attribution and publication times. Set publication fields and publish the parent profile/site settings; the writing navigation key appears only when an article is public.
- Set the non-secret `NEXT_PUBLIC_MEDIA_CLOUD_NAME` for browser-rendered images and the server-side `CLOUDINARY_CLOUD_NAME` fallback. Ensure cover images are `ready` and `public`; private images cannot publish as covers.
- Complete real Cloudinary delivery, screen-reader and real-device reviews before production acceptance.
- Phase 13 is expected to replace the current raw Tiptap JSON editor with a full WYSIWYG studio; Phase 14 is expected to add public article reading pages. Until then, `/writing` is a taxonomy landing and `/sitemap.xml` does not list individual article URLs.
- Archiving preserves audit and revision records and is reversible only by a database owner; permanent deletion is intentionally unavailable.
- The pre-existing credential-exposure warning from earlier phases remains an owner-side warning; no credentials were rotated, revoked, recorded or reproduced.

## Rollback

Revert the listed source, documentation, migration and screenshot changes without touching credentials, Git configuration or unrelated phase work. No live database rollback was required as executed. If the migration is later applied to a real database, reversing it removes writing records and requires explicit database-owner approval.
