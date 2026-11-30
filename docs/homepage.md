# Homepage composition

`GET /api/v1/public/homepage` composes the first published profile with published site settings. It returns the profile name, headline and biography; its registered ready/public portrait with focal point; up to three featured public projects, three featured public articles ordered by publication date, four featured consented public gallery entries, three public initiatives, two public programmes, three public milestones and one public philosophy section. An enquiry URL is returned only from an approved, available, due service with a configured enquiry URL.

The query count is bounded independently of the number of featured projects; project cover references are fetched together. Drafts, confidential projects, private identity sections, unconsented photos and non-public media are omitted. API responses use `no-store`; the frontend fetches server-side without caching.

The homepage uses the approved profile headline as its brand statement and biography as its story. It omits missing sections and uses a compact unavailable state if no profile can be fetched. The official portrait is derived only from the profile's registered public portrait usage, includes intrinsic dimensions and focal coordinates, and is prioritised for loading. The enquiry CTA is omitted if no approved available service supplies an enquiry URL; no contact address is invented.

Featured work, writing and gallery items are curated through their existing featured flags. Initiative/programme and milestone order is based on existing display positions. No additional homepage CMS or production data is introduced in this phase.
