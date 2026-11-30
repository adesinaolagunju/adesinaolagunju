# Phase 22 — SEO, canonical URLs and structured identity

**PARTIALLY IMPLEMENTED. Gate: BLOCKED for full Phase 22 acceptance.** Canonical metadata, public structured identity, several JSON-LD types and isolated checks are in place. The full requested acceptance gate remains open because raw HTML was not inspected for every public route, gallery and portfolio JSON-LD were not exercised with fixture records, and a schema.org or Google Rich Results validator was not run. No ranking or rich-result eligibility is guaranteed.

## Scope and changes

- `backend/core/seo_views.py` adds a publication-filtered structured identity response. It requires a published, approved profile and site settings; uses public social links, education, credentials, articles and non-confidential projects; excludes unapproved/draft records, noindex articles, private contact information and confidential projects. Related organizations use the existing public serializer's publication-safe fallback. Credential IDs and private notes are not returned. Published article canonical overrides are respected where safe.
- `backend/core/urls.py` adds the public endpoint; `backend/tests/test_seo.py` exercises profile/settings gating, public content and draft/confidential/noindex exclusion, and the social visibility setting.
- `frontend/lib/seo.ts` centralizes canonical URLs, standard page metadata and public identity retrieval. Person identifiers use the canonical profile URL and a stable `#person` fragment. `frontend/components/public/json-ld.tsx` serializes JSON and escapes `<` as `\\u003c` per the installed Next.js guidance.
- The public profile page emits `ProfilePage` with `Person`, approved `sameAs`, educational organizations, educational credentials and published works. The homepage emits `WebSite` when public homepage content exists. Article detail emits `Article` and `BreadcrumbList`; gallery detail emits `ImageObject`; project detail emits `CreativeWork`. SoftwareApplication was not inferred for arbitrary projects because the existing data model does not identify which projects are software applications.
- Public static pages now have route-specific titles, canonical URLs and Open Graph/Twitter metadata via the shared helper. Article, gallery and portfolio detail pages derive metadata from public records, including image URL, alt text and dimensions where available. Search and newsletter/token pages retain `noindex`; admin and preview routes inherit `noindex, nofollow` from `frontend/app/(admin)/layout.tsx`.
- Article share links now honor the same existing article canonical override used by its metadata and JSON-LD. No ratings or invented claims were added. Existing headings, alt text and internal navigation are retained.

## Files changed

- Backend: `backend/core/seo_views.py`, `backend/core/urls.py`, `backend/tests/test_seo.py`.
- Frontend shared files: `frontend/lib/seo.ts`, `frontend/components/public/json-ld.tsx`, `frontend/app/layout.tsx`, `frontend/app/(admin)/layout.tsx`, `frontend/components/public/article-pages.tsx`.
- Public pages: `frontend/app/(public)/page.tsx`, `profile/page.tsx`, `about/page.tsx`, `my-story/page.tsx`, `journey/page.tsx`, `philosophy/page.tsx`, `vision/page.tsx`, `education/page.tsx`, `experience/page.tsx`, `skills/page.tsx`, `certifications/page.tsx`, `resume/page.tsx`, `portfolio/page.tsx`, `portfolio/[slug]/page.tsx`, `writing/page.tsx`, `articles/page.tsx`, `articles/[slug]/page.tsx`, `articles/category/[slug]/page.tsx`, `articles/tag/[slug]/page.tsx`, `gallery/page.tsx`, `gallery/[slug]/page.tsx`, `contact/page.tsx`, `initiatives/page.tsx`, `teaching/page.tsx`, `speaking/page.tsx`, `media/page.tsx`, `influences/page.tsx`, `services/page.tsx`, and newsletter, confirmation and unsubscribe pages, all under `frontend/app/(public)/`.
- No dependencies or migrations added. Existing package managers and earlier uncommitted work remain unchanged.

## API, routes and configuration

- New unauthenticated read-only `GET /api/v1/public/structured-identity/<slug>` returns a bounded-by-published-content JSON payload with `slug`, `name`, `headline`, `description`, `same_as`, `education`, `credentials` and `works`. It responds `404` when the profile or its settings is not publicly visible and uses `Cache-Control: no-store`.
- Existing public routes remain unchanged. Canonical origin is derived from `NEXT_PUBLIC_SITE_URL`; the implementation falls back to localhost if absent or invalid. The owner must configure the approved canonical origin before building and running the production application. Existing article canonical overrides may deliberately point to another HTTP(S) canonical URL and should be owner-reviewed.
- Environment names only: `NEXT_PUBLIC_SITE_URL`, `BACKEND_URL`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `PYTHONPATH`, `SECRET_KEY`. No production value or credential is recorded.

## Verification

Commands are from the repository root unless otherwise noted. Environment values below are redacted, including synthetic fixture values, to satisfy the environment-name-only reporting requirement; the commands shown preserve the executable and arguments used.

```text
DJANGO_SETTINGS_MODULE=<isolated test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

DJANGO_SETTINGS_MODULE=<isolated test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

DJANGO_SETTINGS_MODULE=<isolated test settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic test key> backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 162 tests in 31.865s
OK (skipped=4)
```

The four skips are existing PostgreSQL-only newsletter and search tests; this phase's backend test ran on isolated SQLite. A targeted `backend/venv/bin/python backend/manage.py test tests.test_seo --verbosity 1` with the same isolated test environment also passed. No PostgreSQL production database or `backend/db.sqlite3` was used.

From `frontend/`:

```text
npm run lint
> eslint

npm run typecheck
> tsc --noEmit --incremental false

CLOUDINARY_CLOUD_NAME=<synthetic fixture name> npm run build
✓ Compiled successfully in 5.6s
✓ Generating static pages using 3 workers (66/66) in 4.5s
```

`git diff --check` passed for tracked changes. There is no frontend npm test script.

Raw HTML was inspected using real local Django and production Next.js processes against the existing isolated Phase 21 fixture, with a synthetic canonical origin. The command was:

```text
python3 /tmp/opencode/phase22_verify.py
Raw HTML: ProfilePage/Person and Article/BreadcrumbList JSON parse; canonical, OG/Twitter, script escaping and admin/preview/search noindex verified.
```

The script parsed JSON-LD as JSON, checked expected type/name/URL fields, canonical and Open Graph/Twitter tags for the fixture article, verified `<script>` text in an article excerpt was escaped inside JSON-LD, and checked noindex on `/admin`, `/admin/preview/1` and search. This is a structural smoke test, not schema.org vocabulary validation or a Google Rich Results test. The script and fixture settings reside under `/tmp/opencode/`; they are not a persistent repository test harness. Test servers were stopped. No UX screenshots were captured because this phase changes metadata rather than the visible layout.

## Security, limitations and pending checks

- JSON-LD uses only public backend responses and escapes the script-breaking `<` character. No private contact fields, hidden social links, private notes or confidential projects are intentionally exposed. The existing publication and media visibility rules remain authoritative.
- Social-card images appear only when an existing public-ready image is available; no fallback image or rating was invented. Real image delivery and social-platform previews were not checked.
- Many listing pages use their base canonical URL for filtered/query variants. Article SEO overrides are accepted from existing content; the sitemap was not exhaustively reconciled against every article override or every dynamic route in this phase.
- The existing profile data has no immutable public identifier independent of its canonical site URL; the Person `@id` is stable only while the canonical domain and profile path remain stable.
- Credentials are embedded on the profile Person; there is no separate credential detail JSON-LD page. Projects are `CreativeWork`, not `SoftwareApplication`, since the model does not establish that classification. Breadcrumb JSON-LD currently exists on article detail only.
- The smoke test did not inspect every route's raw HTML, validate gallery/portfolio JSON-LD with real fixture records, perform an external structured-data validation, audit accessibility/heading semantics across all routes, or check live production output. Metadata completeness and canonical consistency across every route therefore remain **verification pending**.
- No claims are made about ranking, indexing, rich-result eligibility or third-party validators.

## Owner actions and rollback

1. Configure and verify the approved canonical origin in `NEXT_PUBLIC_SITE_URL` in the build and runtime environments. Review existing article canonical overrides and sitemap consistency.
2. Review and approve public profile, social links, education, credentials and works before publication; no data was invented or seeded into production.
3. In a safe representative environment, inspect every public route's raw HTML and canonical/robots/image tags, including gallery and portfolio detail. Validate JSON-LD with a schema.org validator and, where applicable, the relevant search-engine tools. Complete the accessibility and real-image checks.
4. Revert only the Phase 22 files listed above if needed, preserving prior work and environment settings. No database rollback or migration is required.

No commit, push, deployment, production migration, credential change, live email or production-data modification was performed.
