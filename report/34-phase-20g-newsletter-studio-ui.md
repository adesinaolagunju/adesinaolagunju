# Phase 20G — Newsletter Administration Studio

**COMPLETED WITH WARNINGS.** The newsletter Studio is now a dedicated, real-data editorial and delivery workspace. All seven planned sections are implemented and reachable from the Studio navigation; the public newsletter is integrated into the homepage, footer, article listing, article detail and dedicated page. Browser verification drove the actual Django API through the Next.js BFF in Chrome, captured 49 screenshots at 390px, 768px and 1440px, and exercised the filters, drawers, dialogs, rich-text editor, preview, retry and suppression flows. Backend and frontend checks pass. Remaining warnings are the inherited gated PostgreSQL concurrency test and production configuration/operational items that cannot be completed from this repository.

## Implemented

### Backend

- Added superuser-protected, private/no-store/noindex admin endpoints in `backend/core/urls.py` and `backend/core/newsletter_views.py`:
  - `GET /api/v1/admin/newsletter/overview`
  - `GET/POST /api/v1/admin/newsletter/suppressions`
  - `DELETE /api/v1/admin/newsletter/suppressions/<id>`
  - `GET /api/v1/admin/newsletter/config`
  - `GET /api/v1/admin/newsletter/deliveries`
  - `POST /api/v1/admin/newsletter/deliveries/<id>/retry`
- The overview endpoint derives every figure from stored records: subscriber totals and statuses, suppression count, 24-month growth series, campaign totals and status breakdown, recent campaign progress, delivery states, retryable count and transactional outbox states. It explicitly states that provider acceptance does not confirm inbox delivery. No estimate, placeholder or sample statistic is generated.
- Campaign list and detail responses now expose real recipient counts and accepted/failed/uncertain delivery totals for progress display; detail remains independently protected.
- Suppression management validates email addresses, requires explicit confirmation, records admin audits, marks matching subscribers unsubscribed and invalidates unused consent tokens. Only `reason='admin'` records can be removed; unsubscribe and privacy suppressions return `409` and remain protected.
- Configuration status reports availability and presence only. It returns reason codes, setup instructions and operational warnings, but never returns credential values, sender addresses or provider keys.
- Delivery reports return paginated, filtered real delivery rows with campaign title/status, attempt count, provider status/id, next retry, failure class and ordered attempt history. Invalid pages are rejected with `400`.
- Added conservative manual retry logic in `backend/core/newsletter_campaigns.py`. Only definitively provider-rejected deliveries (`state='failed'`, `failure_class='provider_rejected'`), below the attempt limit and inside the idempotency retention window, with an active campaign, may be queued. The stable provider idempotency key is reused. Uncertain, suppressed, skipped, expired-lease and exhausted-budget outcomes stay terminal and return `409` with a safety reason.
- Added seven regression tests in `backend/tests/test_newsletter_studio.py` for real aggregates, campaign progress, authentication, suppression controls, status-only config output, delivery search/attempts and conservative retry eligibility.

### Newsletter Studio

- Added nested App Router routes under `frontend/app/(admin)/admin/(studio)/newsletter/` for Overview, Subscribers, Campaigns, Campaign editor (new and detail), Delivery reports, Suppression and Settings, with a shared section navigation consistent with the existing Studio shell.
- Added shared primitives in `frontend/components/admin/newsletter-shared.tsx`: authenticated fetch hook with reload, status pills, skeletons, error banners, progress meters, pagination, accessible `<dialog>` confirmations and detail drawers. No native `window.confirm` is used in the new workspace.
- Overview (`newsletter-overview.tsx`) renders real subscriber and delivery cards, a keyboard-accessible interactive growth chart with an equivalent screen-reader table, status breakdown, recent campaign progress and queue status. Provider accepted is labelled “Provider received; inbox not confirmed”; uncertain outcomes are labelled as not retried automatically.
- Subscribers (`newsletter-subscribers.tsx`) provides a responsive table with search, status/date/sort filters, pagination, reset, detail drawer, consent history, suppression/delete actions with explicit confirmations, and a filtered CSV export link that reuses the displayed filter set. Destructive actions preserve suppression and use delete-or-anonymize semantics where history references the address.
- Campaigns (`newsletter-campaigns.tsx`) lists title, subject, status, last modified, recipients and delivery progress, with create, duplicate, preview, delete, archive, pause, resume and cancel controls. Every destructive or delivery-affecting action uses an accessible confirmation dialog. The browser run found and corrected a real integration defect where card-level Delete was sent to the action endpoint instead of the dedicated `DELETE` endpoint.
- Campaign editor (`newsletter-campaign-editor.tsx`) integrates the existing rich-text editor, autosave state, desktop/mobile preview iframe, test-send workflow and explicit activation confirmation.
- Delivery reports (`newsletter-deliveries.tsx`) show actual state counts, search by recipient/provider ID, state and campaign filters, attempt history, provider failure classes, uncertain warnings and only supported retry/pause/resume/cancel controls. Buttons that cannot legally act are disabled or hidden with a reason.
- Suppression (`newsletter-suppression.tsx`) supports validated add and administrator-only remove flows, reason filters, pagination and clear protected-record indicators.
- Settings (`newsletter-settings.tsx`) shows subscription/campaign/outbox/test-send availability, status-only provider/sender/privacy readiness, reason codes, server setup instructions and operational warnings. It contains no editable configuration field and no credential or address value.
- BFF mappings in `frontend/app/api/studio/[resource]/route.ts` and `frontend/app/api/studio/[resource]/[id]/route.ts` allowlist the new resources and forward bounded, validated query strings and mutations through the existing origin, CSRF and authenticated-cookie checks. Retry and campaign deletion use their dedicated methods and endpoints.

### Public integration and visual quality

- Refined the public newsletter form and panels in `frontend/components/public/newsletter.tsx` and `frontend/components/public/newsletter-panel.tsx`, then integrated them into the homepage, site footer, article listing, article detail and `/newsletter` page.
- Public subscription remains server-gated by validated configuration. When disabled, the operational form is replaced by a plain unavailable message. Consent is required and labelled; loading, error and success states are visible and accessible.
- Preserved the approved palette and typography: Navy `#14213D`, Green `#167D4B`, Gold `#E5B45A`, Soft White `#FAFAF7` and Graphite `#252A32`.
- Added responsive newsletter Studio and public CSS in `frontend/app/globals.css`, including contained table scrolling, wrapping section navigation, mobile drawers/dialogs, chart layout, focus-visible styling and reduced-motion-safe transitions.

## Verification

- `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key venv/bin/python manage.py test tests --verbosity 1`: **148 tests passed, 1 skipped**. The skip is the gated PostgreSQL concurrency test from Phase 20E.
- `npm run lint`: passed with no warnings or errors.
- `npm run typecheck`: passed.
- `CLOUDINARY_CLOUD_NAME=test-cloud npm run build`: passed; all newsletter routes appear in the production route table.
- Configuration preflight against the isolated browser fixture reported no validation errors.
- Browser evidence: `frontend/scripts/capture-newsletter-studio.mjs` launched an isolated Django server, a production Next.js server and headless Chrome, signed in through the real `/admin` form, then interacted with every Studio section and public integration page. No mocked backend responses were used.
- The browser run asserted real data rendering, chart toggling, filtered subscriber results, consent history, dialog focus containment and Escape handling, campaign create/save/preview/duplicate/delete/test-send/activate confirmations, delivery filtering, attempt history, retry confirmation, suppression add/remove, status-only settings, public consent fields and reduced-motion transitions. It also checked horizontal overflow at each tested width; the initial 768px table/navigation overflow was fixed and re-verified.
- **49 screenshots** are in `report/assets/phase-20g/`, covering every newsletter workspace section at 390px, 768px and 1440px, plus interaction states and public pages. Representative files include `overview-chart-1440.png`, `subscribers-filter-1440.png`, `subscriber-detail-390.png`, `editor-preview-1440.png`, `delivery-retry-dialog-1440.png`, `suppression-1440.png`, `settings-no-credentials-1440.png`, `public-home-390.png` and `public-article-detail-768.png`.
- No commits, pushes, deployments, credential changes, production migrations or live emails were performed. The existing `backend/db.sqlite3` was not used or modified.

## Warnings and verification pending

- The PostgreSQL concurrency test from Phase 20E remains skipped because no disposable PostgreSQL instance was supplied. Set `NEWSLETTER_TEST_POSTGRES_URL` (never `DATABASE_URL`) to a disposable database and rerun the backend suite.
- Browser evidence used deliberately fake, isolated fixture data and credentials. It verifies interface behaviour and integration, not production deliverability or owner-approved content.
- Live Resend delivery was intentionally not exercised. Provider acceptance in the UI still means “provider received the message,” never “arrived in the inbox”; mail-client/provider reports remain the source of truth for deliverability.
- Edge/WAF rate limits, forwarded-header overwrite, campaign/outbox workers, approved privacy/sender configuration and manual retention execution remain production operator responsibilities described in `report/33-phase-20f-newsletter-privacy-retention-abuse.md`.

## Owner actions

1. Supply a disposable PostgreSQL URL through `NEWSLETTER_TEST_POSTGRES_URL` and rerun the full backend suite.
2. Complete the production environment setup instructions shown in Studio Settings, run `check_newsletter_config`, and provision the campaign and outbox workers.
3. Configure edge/WAF limits and forwarded-header handling as described in Phase 20F; keep credentials and addresses out of source control and browser-facing interfaces.
4. Review provider and inbox-level reports separately. Investigate uncertain deliveries rather than replaying them; use manual retry only for explicitly allowed definitive rejections.
5. Run retention only under operator control with an explicit dry run followed by an approved apply. No scheduler or request handler performs cleanup automatically.
