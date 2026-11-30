# Influences and professional services

`Influence` and `Service` records are profile-scoped, ordered, and use the existing draft, approval and scheduled-publication lifecycle. Public lists require a published profile and site settings and return only due, approved, published records. No names, third-party personal information, books or service offerings are seeded.

An influence contains an approved name, contribution, category, optional public reference and optional book title/URL. The private note is available to authorized Studio editors only and is never serialized publicly. Include third-party personal details in public fields only after approval; naming an influence does not imply an endorsement.

A service contains an approved name, description, category, optional public reference, availability and optional enquiry URL. The public API suppresses the enquiry URL when the service is unavailable. The page shows an enquiry CTA only when an available published service has an approved HTTP(S) enquiry URL; no default contact destination or unconfirmed offering is invented.

Public endpoints are `GET /api/v1/public/influences` and `GET /api/v1/public/services`. Protected list/create endpoints are `/api/v1/admin/editorial/{influences,services}`, with revision-checked update/archive at `/<id>`. The matching same-origin BFF routes use `/api/studio/editorial-{influences,services}`. Studio: `/admin/editorial`. Public pages: `/influences`, `/services`.

Lists are capped at 500 records. A published service can remain visible as unavailable; set it to draft or archive it to remove the description entirely. Public endpoints and frontend fetches use `no-store`. An owner must supply and explicitly approve all public content and links before publication.
