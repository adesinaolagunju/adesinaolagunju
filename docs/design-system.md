# Design system

The internal showcase is `/admin/design-system` and requires a verified administrator session. It contains illustrative component examples only; it is not published site identity or production content.

## Foundations

- Presidential Navy `#14213D`, Green `#167D4B`, Gold `#E5B45A`, Soft White `#FAFAF7`, Graphite `#252A32`; semantic surface, text, border, link and focus variables are in `frontend/app/globals.css`.
- Montserrat Variable for headings, Inter Variable for interface text, and Playfair Display Variable for editorial text are locally bundled through Fontsource. No user-facing font requests to Google are required for these three faces.
- Layout uses a four-column small-screen grid, twelve columns from 768px, a 1280px maximum container, 4/8px-based spacing and a 70-character prose measure.
- Components in `frontend/components/design-system/` include buttons, cards, labeled fields, tabs with keyboard navigation, native dialog, skeletons and breadcrumbs. `:focus-visible` is explicit. Motion is restrained and `prefers-reduced-motion` disables nonessential animation.
- Gold is an accent, not low-contrast body copy. Do not assume every possible foreground/background combination is accessible; check new combinations individually.

## Identity

`GET /api/v1/public/site-settings/<profile-slug>` and same-origin `GET /api/site-settings/<profile-slug>` expose only an approved, currently published profile and its approved, currently published settings. Identity media must be referenced by a `MediaUsage` with role `logo` or `portrait` for that profile, and the asset must be public and ready. Private/unready assets and internal metadata are excluded. The profile slug is explicit; the system does not choose or hardcode an identity. These routes return 404 when the profile or settings is not public and use `no-store`.

## Verification

`node scripts/capture-design.mjs` from `frontend/` runs a local, isolated mock authentication server and a headless Chrome instance against the production build. It captures the internal showcase at 360, 390, 768, 1024 and 1440 pixels, plus dark and reduced-motion variants; it checks horizontal overflow, arrow-key tabs, dialog keyboard activation/escape and the reduced-motion CSS override. The mock exists only in the test process; screenshots contain illustrative component content, not production data. This is a smoke test, not a complete accessibility audit or screen-reader test.
