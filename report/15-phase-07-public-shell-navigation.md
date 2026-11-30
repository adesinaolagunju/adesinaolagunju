# Phase 07 — public shell and navigation

**Status: IMPLEMENTED — VERIFICATION PENDING.** The shell and publication-aware navigation are implemented and isolated browser checks pass. Live published data, real devices, screen readers and a full accessibility audit remain unverified.

## Scope and files

- Extended `backend/core/content_views.py` and `serializers.py` so public site settings include safe published social links and publication-derived navigation keys without admin metadata. Added coverage in `backend/tests/test_content.py`.
- Organized public and admin pages under `frontend/app/(public)/` and `frontend/app/(admin)/` without changing their URLs. Moved the existing loading boundary to the admin group so request-time public content is present without JavaScript. Global Cache Components and partial prefetching remain enabled.
- Added `frontend/lib/public-site.ts`, `frontend/components/public/navigation.tsx` and `shell.tsx`: request-time public settings, responsive sticky header, wordmark, active links, non-modal mobile menu, Escape/focus restoration, theme toggle, skip link and footer. Social links are restricted to safe HTTP(S) URLs.
- Replaced the starter homepage's framework promotion with a neutral preparation state. Added published biography rendering at `/about`, public error/retry and root not-found views, and publication-filtered `/sitemap.xml`. Updated `frontend/app/globals.css` and `.env.example`.
- Regenerated `frontend/lib/schema.generated.ts`, added `frontend/scripts/capture-public.mjs`, `docs/public-shell.md`, and updated `docs/api.md`. Adjusted the existing SQLite concurrent-edit test to allow both writers to be safely rejected by SQLite locks before retrying one; it still verifies no lost update.
- No dependencies, models or migrations added. Existing SQLite and configured PostgreSQL databases were not accessed or modified.

## Navigation and environment

- Django `/api/v1/public/site-settings/<slug>` returns navigation and social links only from approved, currently published content. About is visible only for a public profile with biography text. Work, Writing, Gallery and Contact remain defined but hidden: their publication models and pages do not yet exist.
- Public routes `/`, `/about`, `/sitemap.xml`; existing same-origin site-settings route remains. No public admin link. When published settings or the backend are unavailable, the shell uses a neutral Home label and omits content-dependent links.
- New frontend server environment name `SITE_PROFILE_SLUG`; existing `BACKEND_URL` and `NEXT_PUBLIC_SITE_URL` remain relevant. No values or credentials recorded.

## Verification

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **37 passed** with isolated SQLite, including published navigation, unsafe/draft social-link filtering and settings visibility.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase07-schema-final.json`: passed. `npx openapi-typescript /tmp/opencode/phase07-schema-final.json -o lib/schema.generated.ts` regenerated types.
- From `frontend/`: `npm run lint`, `npm run build`, then `npm run typecheck` passed. An initial parallel typecheck encountered stale generated Next route types after moving folders and a TypeScript narrowing error; the narrowing was fixed and the post-build typecheck passed.
- `node scripts/capture-public.mjs` from `frontend/`: passed against local Next.js, headless Chrome and an isolated fixture backend. Checked published homepage and About HTML with JavaScript disabled, visible fixture internal links, no public admin link, sitemap filtering, theme toggle, mobile keyboard opening/Escape/focus restoration, active route, unavailable-content retry, and no horizontal overflow at 360/390/768/1024/1440px. External fixture social links were not followed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py`: passed existing isolated auth, preview and mocked media regression test.
- Initial tests exposed a pre-existing SQLite competing-write test flake when both writes hit locks; the test was corrected to accept that safe outcome and rerun successfully. Initial no-JavaScript checks exposed the root loading boundary hiding streamed public content; moving that boundary to the admin group and using blocking request-time public layouts resolved the test. Temporary build experiments disabling Cache Components were reverted; both original Next features remain enabled.

## UX evidence

Screenshots use only an isolated fixture identity: [mobile](assets/phase-07/public-390.png), [mobile menu](assets/phase-07/public-menu-390.png), and [desktop](assets/phase-07/public-1440.png).

## Warnings and owner actions

- Set `SITE_PROFILE_SLUG` privately in the frontend server environment and publish approved profile/settings/social content when ready. No production content was created. Live PostgreSQL/Cloudinary and deployment verification remain outstanding.
- Work, Writing, Gallery and Contact are intentionally hidden until their content and pages are implemented; they were not invented in this phase. Theme preference is not persisted after a full reload. The retry UI handles unavailable requests, but no offline cache or service worker was added.
- The automated browser smoke test is not a full screen-reader, real-device or WCAG audit. Previous authentication and rate-limiting warnings remain.

## Rollback

Revert this phase's listed files and route-group moves, restoring the previous starter homepage and root loading boundary without touching unrelated work, credentials or databases. No database rollback is required.
