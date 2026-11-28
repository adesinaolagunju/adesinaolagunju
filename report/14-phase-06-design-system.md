# Phase 06 — design system and visual language

**Status: COMPLETED WITH WARNINGS.** The design foundations, components, protected showcase and public identity API are implemented. Automated visual, keyboard and selected contrast checks passed; a comprehensive WCAG audit, screen-reader review and live-data verification remain pending.

## Scope and files

- `frontend/app/globals.css` and `frontend/app/layout.tsx`: semantic light/dark tokens, specified five brand colours, locally bundled Montserrat/Inter/Playfair Display, 4/8px-based spacing, twelve-column desktop grid, 1280px container, 70ch prose, focus states and reduced-motion fallback. Replaced starter metadata with generic metadata, not a fabricated identity.
- `frontend/components/design-system/primitives.tsx` and `interactive.tsx`: buttons, cards, labeled fields, keyboard-accessible tabs, native dialog, skeletons, breadcrumbs and restrained Motion reveal.
- `frontend/app/admin/design-system/page.tsx` and dashboard link: internal showcase gated by the existing verified administrator session. Example text is illustrative, not production content.
- `backend/core/content_views.py`, `serializers.py`, `urls.py`, and `tests/test_content.py`: public, approved site identity and public/ready referenced media through `/api/v1/public/site-settings/<slug>`. The explicit profile slug avoids choosing or hardcoding an identity; drafts, unapproved settings, private and failed media are excluded.
- `frontend/app/api/site-settings/[slug]/route.ts`: same-origin, allowlisted, uncached public settings BFF. `frontend/lib/schema.generated.ts` regenerated from the OpenAPI schema.
- `frontend/scripts/capture-design.mjs`, `docs/design-system.md`, and `docs/api.md`: isolated visual/keyboard smoke test and documentation. Seven screenshots are under `report/assets/phase-06/`.
- Added `motion` 14.14.0 and `@fontsource-variable/inter`, `montserrat`, and `playfair-display` 5.3.0 to `frontend/package.json` and lockfile. Existing framework versions unchanged.

## Migrations, routes and environment

No models or migrations changed; no live database, external provider, or production data was accessed. The existing SQLite file was not opened or modified. New routes are `/admin/design-system`, `/api/site-settings/<slug>`, and Django `/api/v1/public/site-settings/<slug>`. Existing settings names `BACKEND_URL` and `CLOUDINARY_CLOUD_NAME` are used; no new credential variables or values.

## Verification

- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests`: **36 passed** in disposable SQLite, including approved identity/settings, media visibility and metadata-leak tests.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py makemigrations --check --dry-run`: passed.
- `PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase06-schema-final.json`: passed. `npx openapi-typescript /tmp/opencode/phase06-schema.json -o lib/schema.generated.ts` regenerated types from the validated schema.
- From `frontend/`, `npm run lint`, `npm run typecheck`, and `npm run build`: passed.
- `node scripts/capture-design.mjs` from `frontend/`: passed against local Next.js and an isolated mock authentication/settings server. Headless Chrome checked no horizontal overflow at 360/390/768/1024/1440px, reduced-motion override, arrow-key tab selection/focus, dialog keyboard activation and Escape, and settings BFF behavior. It captured screenshots without actual user or production data. The first keyboard run failed to activate the dialog with the simulated Enter event; the test was corrected to exercise native Space activation and passed.

## UX evidence

- [360px](assets/phase-06/showcase-360.png), [390px](assets/phase-06/showcase-390.png), [768px](assets/phase-06/showcase-768.png), [1024px](assets/phase-06/showcase-1024.png), [1440px](assets/phase-06/showcase-1440.png)
- [Dark 390px](assets/phase-06/showcase-dark-390.png), [reduced motion 390px](assets/phase-06/showcase-reduced-motion-390.png)
- Representative calculated WCAG contrast ratios: light body 13.79:1, light muted on surface 7.56:1, light link 7.91:1, navy button 15.28:1, green button 5.16:1, dark body 16.99:1, dark muted on surface 9.49:1, dark link 11.19:1, gold on navy 8.37:1. Light control border on white is 4.70:1 and dark border on surface is 5.17:1. These are selected pairs, not a full WCAG 2.2 AA certification.

## Limitations and owner actions

- No full screen-reader, manual keyboard sweep, real-device testing, or comprehensive automated accessibility audit was performed. Screenshots use a mock session and illustrative content. Real published identity requires approved profile/settings and correctly registered public, ready media references.
- PostgreSQL and live Cloudinary verification remain outstanding from prior phases. Existing production authentication, rate-limit and deployment warnings remain.
- The public starter page is not yet populated with approved identity data; the new API is available for later integration. No production content was created.

## Rollback

Revert the phase's listed source, documentation and manifest changes without touching credentials or unrelated work; remove generated screenshot files only if desired. No database rollback is required.
