# Phase 22B — Advanced SEO and structured identity

**PARTIALLY IMPLEMENTED — verification and implementation remain pending.** The project classification, initial identity expansion, selected breadcrumbs and a persistent raw-HTML smoke test are implemented and pass isolated checks. The full Phase 22B completion gate is **not met**: the harness does not cover the entire route inventory or launch/seed its own fixture stack, several requested canonical and social-image protections are not implemented, and complete semantic/negative-route testing remains outstanding. Production verification was not performed.

## Implemented

- Added a backwards-compatible `Project.classification` choice field: `creative_work` (default), `software`, `website`, `web_app`, `mobile_app` and `open_source`. Added optional `application_category` and `operating_system`, exposed all three in the existing admin and public serializers and the portfolio Studio editor. Existing projects retain the conservative `creative_work` classification.
- The project detail page maps explicit software/web-app/mobile-app classifications to `SoftwareApplication`, websites to `WebSite`, and other classifications to `CreativeWork`. Optional application category and operating system are included only when supplied. No price, rating, download count or inferred application category is generated.
- Extended the public structured identity response with public-ready portrait, published education qualifications, non-confidential public experience, published initiatives and visible skills. The Person includes portrait, qualifications, occupations, current organizations and expertise where present. Former organizations are not represented as current `worksFor`. Published content and related public profile visibility remain required.
- Article structured data references the central Person identifier only when the public author name exactly matches the published identity name; otherwise it retains the actual public author name rather than asserting an unverified relationship. The homepage references the Person only when its public name matches the selected profile. The profile retains its central `#person` identifier.
- Added BreadcrumbList structured data for public gallery and portfolio detail pages, in addition to the existing article breadcrumb.
- The existing sitemap adds locally canonicalized article paths from published, indexable structured identity works. Externally canonicalized article URLs are not added.
- Added a production canonical-origin preflight and an initial persistent raw-HTML smoke harness, plus `docs/seo-production.md`.

## Files, migration and dependencies

- Backend: `backend/core/models.py`, `backend/core/portfolio_serializers.py`, `backend/core/seo_views.py`, `backend/tests/test_seo.py`, new `backend/core/migrations/0022_phase22b_project_classification.py`.
- Frontend: `frontend/components/admin/portfolio-editor.tsx`, `frontend/lib/portfolio.ts`, `frontend/lib/public-portfolio.ts`, `frontend/lib/seo.ts`, `frontend/app/(public)/page.tsx`, `frontend/app/(public)/articles/[slug]/page.tsx`, `frontend/app/(public)/portfolio/[slug]/page.tsx`, `frontend/app/(public)/gallery/[slug]/page.tsx`, `frontend/app/sitemap.xml/route.ts`, new `frontend/scripts/check-canonical-origin.mjs` and `frontend/scripts/verify-seo-html.mjs`.
- Documentation: `docs/seo-production.md` and this report. No dependencies added or removed.
- Migration 0022 adds three fields and defaults existing project classifications to `creative_work`. It was applied only to isolated test databases and an explicitly isolated SQLite fixture; no production migration or `backend/db.sqlite3` access occurred.

## Route and structured-data verification matrix

| Area | Implementation | Local verification |
| --- | --- | --- |
| Profile and Person | Expanded published identity fields | Raw HTML smoke test parsed ProfilePage/Person and asserted central Person `@id`; backend tests cover visibility. |
| Published article | Existing Article/BreadcrumbList; conditional Person reference | Raw HTML smoke test parsed Article and BreadcrumbList, checked canonical and social tags. Full author-identity matrix not tested. |
| Software project | Explicit Studio classification and SoftwareApplication | Raw HTML smoke test used a published isolated software fixture and checked type and breadcrumbs. |
| Other portfolio classifications | CreativeWork/WebSite mapping | Backend default/serializer tested; raw HTML for all classifications not tested. |
| Gallery detail | Existing ImageObject and new BreadcrumbList | Implemented; raw HTML with a gallery fixture not tested. |
| Admin, preview, search, confirmation and unsubscribe | Existing noindex metadata | Raw HTML smoke test checked these routes for `noindex`. Authentication remains the security boundary. |
| Other biography, education, category/tag and public pages | Existing metadata; additional requested breadcrumbs not all implemented | Exhaustive raw HTML inventory and heading/link/social checks not run. |
| Sitemap and canonical overrides | Local article paths added; external article canonicals omitted | No complete sitemap/canonical consistency or pagination/filter audit was run. |

## Test evidence

Commands below were run from the repository root unless otherwise noted. Environment values are redacted, including synthetic fixture values; the executable and arguments are shown. This report contains environment-variable names only.

```text
DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

DJANGO_SETTINGS_MODULE=<isolated settings> PYTHON_DOTENV_DISABLED=<disabled> SECRET_KEY=<synthetic key> backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 163 tests in 22.412s
OK (skipped=4)
```

The four skips are existing PostgreSQL-specific newsletter and search tests; they were **not** rerun or claimed as passed in this phase. A targeted run of `backend/venv/bin/python backend/manage.py test tests.test_seo tests.test_portfolio --verbosity 1` with the isolated settings passed eight tests.

From `frontend/`:

```text
npm run lint
> eslint

npm run typecheck
> tsc --noEmit --incremental false

CLOUDINARY_CLOUD_NAME=<synthetic fixture name> npm run build
✓ Compiled successfully in 2.7s
✓ Generating static pages using 3 workers (66/66) in 2.7s
```

An initial typecheck found mismatched generated portfolio types after adding classification; the compatibility types were adjusted and the final check passed. `node scripts/check-canonical-origin.mjs` without a configured origin exited 1 with the expected privacy-safe preflight message; a positive production-domain preflight was not run.

The following persistent smoke harness was run from `frontend/` against real local Django and production Next.js with a synthetic published profile, article and classified software project in an isolated SQLite fixture:

```text
SEO_TEST_ORIGIN=<local fixture origin> SEO_TEST_CANONICAL_ORIGIN=<synthetic canonical origin> SEO_TEST_ARTICLE_SLUG=<fixture slug> SEO_TEST_SOFTWARE_SLUG=<fixture slug> node scripts/verify-seo-html.mjs
Raw HTML SEO smoke checks passed (profile, article, optional software, admin, preview, search and newsletter token pages).
```

The harness checks JSON syntax and selected types/identifiers; it is not a schema.org semantic validator. The fixture settings and seed used for this run are under `/tmp/opencode/`, not in the repository. The local servers were stopped. There is no npm automated test script in the existing frontend package.

## Privacy and outstanding work

- The endpoint continues to require an approved published profile and site settings and uses the existing public managers. Confidential experience, draft/confidential projects and hidden social links are excluded. JSON-LD remains escaped for script context. Tests cover selected exclusions, not the entire requested private-data matrix.
- No complete local Schema.org property/value semantic validation, external Schema.org validation, Rich Results test or live search-engine inspection was performed. Successful JSON parsing is not proof of vocabulary validity or rich-result eligibility.
- The persistent harness is a **smoke test**: it does not create its own isolated fixture database, start its own servers, enumerate all routes, validate all heading/description/image requirements, or test gallery, category/tag, noindex content and private/draft 404 behavior comprehensively. A persistent fixture and full route audit remain required.
- Person linkage is conditional and is not present across all applicable portfolio, website and article entities. Initiatives are exposed in the identity response but not yet mapped into the Person graph; full professional affiliations and a complete identity relationship audit remain outstanding.
- BreadcrumbList is not yet implemented for all requested biography, education, experience, certification, category and tag routes. Dynamic not-found HTTP behavior and canonical consistency for query pages, pagination, alternate domains and every article override are not comprehensively verified.
- An approved default social-image configuration is not implemented. The existing application may still fall back to a localhost origin when configuration is missing; the new preflight is not automatically enforced by production startup. It must be made a deployment gate, and its handling of private/reserved IPs needs further review.
- Sitemap inclusion currently handles relative canonical article paths; same-origin absolute canonical overrides and the complete sitemap/metadata consistency matrix need review. No production URL was submitted to a validator.

## Owner actions and rollback

Review `docs/seo-production.md`, configure and validate the approved canonical origin, review public claims and project classifications, and explicitly approve any production migration and deployment. Complete the remaining local implementation and route/semantic audit before declaring Phase 22B functionally complete; external validator and production inspections may follow separately. There is no guarantee of indexing or ranking.

To roll back, revert only the Phase 22B changes listed above. Reversing migration 0022 removes the stored classification/category/platform values; it requires an approved backup and explicit database-owner authorization for any non-disposable database. No commit, push, deployment, production migration, credential change, live email or production-data modification was performed.
