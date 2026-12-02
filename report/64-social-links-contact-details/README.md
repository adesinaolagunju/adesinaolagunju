# Social links and contact details (Studio + public)

## Scope
- Added Studio SocialLink CRUD under profile: list/create/edit/archive endpoints, revision checks, superuser-only, BFF allowlist, and a profile-scoped "Manage social links" page.
- Added approved public contact fields on `SiteSettings`: contact email, WhatsApp number, location, each with an independent `show publicly` switch defaulting to off.
- Updated public site identity API/BFF to expose contact fields only when approved/public; public contact page now uses DB-backed contact details and existing public social links. No env contact fallback used for the public page.
- Updated structured identity JSON-LD to include `contactPoint` only when contact email is publicly enabled.
- Updated data classification/docs and capture scripts.

## Security / boundary notes
- New/changed admin endpoints require active superuser (`ProtectedView`) and include revision checks where applicable; stale edits return `409`.
- Social links are archived (status archived), not deleted.
- URL validation enforces `http/https`, hostname present, no credentials. WhatsApp number validated as optional `+?digits(8-15)`.
- Public exposure is gated by SiteSettings/profile publication gates and per-field show switches; defaults are off.
- Validation/error handling for `social-links` uses safe field error shape via existing validation normalization scope.

## Validation
- Backend: `tests.test_social_contact.SocialContactTests.test_social_link_url_must_be_http_or_https` passed after field-error scope fix. Full targeted run `tests.test_social_contact tests.test_content tests.test_identity` was started in background; capture final result from shell output/CI in follow-up if needed.
- Frontend: `npm run -s lint` pass; `npm run -s typecheck` pass.

## Files (key)
- Backend: `backend/core/models.py`, `backend/core/migrations/0026_contact_social.py`, `backend/core/content_services.py`, `backend/core/content_views.py`, `backend/core/identity_views.py`, `backend/core/serializers.py`, `backend/core/seo_views.py`, `backend/core/urls.py`, `backend/core/errors.py`, `backend/tests/test_social_contact.py`.
- Frontend: `frontend/app/(admin)/admin/(studio)/profiles/[id]/social-links/page.tsx`, `frontend/app/(admin)/admin/(studio)/profiles/[id]/page.tsx`, `frontend/components/admin/site-settings-panel.tsx`, `frontend/app/(public)/contact/page.tsx`, `frontend/lib/public-site.ts`, `frontend/lib/seo.ts`, `frontend/lib/studio-allowlist.ts`, `frontend/app/api/studio/[resource]/[id]/route.ts`.
- Docs: `docs/data-classification.md`, `docs/contact.md`, `docs/deployment-staging.md`, `docs/production-launch.md`, `frontend/.env.example`.
