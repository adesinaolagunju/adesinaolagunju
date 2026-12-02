# 05 — Portfolio and case studies

## What this screen is for

`/admin/profiles/[id]/portfolio` has two tabs:

| Tab | What it edits | Backend |
| --- | --- | --- |
| Case studies | Project records with narrative sections, metrics, links, cover and gallery images. | `/api/v1/admin/portfolio/projects` |
| Technologies | Reusable technology names attached to projects. | `/api/v1/admin/portfolio/technologies` |

Public pages: `/portfolio` (list) and `/portfolio/[slug]` (case study).

Unlike the career editor, a project is saved as **one nested payload**: the project row plus all sections, metrics, links and gallery rows in a single `POST`/`PATCH`. Completely empty nested rows are dropped automatically on save before sending (sections require slug/title/body; metrics require label/value/evidence or approved claim; links require label/url or public flag; gallery rows require asset/caption/confidential/non-default role). Invalid non-empty nested rows still fail the whole save.

## A. Technologies tab

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Name | `name` | Yes | Text, 160 | Non-blank | Tag name in the project “Stack” list. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Filter key and stable identifier. |
| Position | `position` | No | Number, ≥ 0 | Default 0 | Order in the stack list and the technology filter. |
| Status | `status` | Yes | `draft` / `published` / `archived` | Standard gate | Only `published` can be public. |
| Approved | `approved` | No | Checkbox | Standard gate | Required for public visibility. |
| Publish at | `publish_at` | No | `datetime-local`, blank → `null` | Standard gate | A technology only renders inside a project when the technology itself is public and due. |

Important behaviour:

- The technology selector on a project lists **all** technologies for the profile, including drafts. Selecting a draft technology is allowed, but the public project payload filters technologies through `Technology.public`, so the tag will not appear until the technology is published, approved and due.
- Each technology row has an **Archive** button. It confirms, then sends `DELETE /api/v1/admin/portfolio/technologies/{id}` with `expected_revision` and archives the row (soft delete). No permanent delete.
- Saving a technology sends `publish_at` and `expected_revision` (for edits), and the form clears after save.
- Technologies have no description field; only name, slug, position and publication state.

## B. Case-study (project) fields

### B1. Identity and classification

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Title | `title` | Yes | Text, 200 | Non-blank | Case-study heading and list title. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Public URL `/portfolio/<slug>`. |
| Category | `category` | Yes | Text, 100 | Non-blank | Uppercase eyebrow on the case study; used for the portfolio category filter. |
| Project classification | `classification` | Yes | Select | One of `creative_work`, `software`, `website`, `web_app`, `mobile_app`, `open_source` | Passed to the public payload; used by the portfolio grid/filter UI. |
| Application category (optional) | `application_category` | No | Text, 120 | — | Metadata in the public payload. |
| Operating system or platform (optional) | `operating_system` | No | Text, 120 | — | Metadata in the public payload. |
| Role | `role` | Yes | Text, 200 | Non-blank | “Role: …” line under the summary. |
| Summary | `summary` | No | Multiline | Text | Hero paragraph. |

### B2. Narrative fields

These are plain text fields on the project itself, separate from the nested “Rich sections”.

| UI label | Field | Public effect |
| --- | --- | --- |
| Problem | `problem` | “Problem” section. |
| Solution | `solution` | “Solution” section. |
| Architecture | `architecture` | “Architecture” section. |
| Outcomes | `outcomes` | “Outcomes” section. |
| Lessons | `lessons` | “Lessons” section. |
| Private note | `private_note` | **Never public.** Not present in any public serializer. |

All are optional and have no model length limit; the BFF caps the whole request at 64 KiB.

### B3. Dates

| UI label | Field | Rule |
| --- | --- | --- |
| Start precision | `start_precision` | `""`, `year`, `month` or `day`; optional for projects. |
| Start year | `start_year` | Number; required when precision is set. |
| End precision | `end_precision` | Optional. |
| End year | `end_year` | Number; required when end precision is set. |
| Ongoing | `is_ongoing` | When on, no end date may be set. |

**UI limitation:** the form only renders **Start precision + Start year** and **End precision + End year**. It does not render start/end month or day inputs, even though the backend models and serializers accept them. Choosing “Year and month” or “Full date” and saving will fail validation because the month/day components are missing (unless they were already present on the record and are carried through unchanged). This is the single most common portfolio save failure caused by the UI.

The date range is also used for sorting (`-featured`, `featured_order`, `-start_year`, id) and for the `formatRange` label. If no precision is set, the public page shows “Dates withheld”.

### B4. Flags and publication

| UI label | Field | Default | Rule | Public effect |
| --- | --- | --- | --- | --- |
| Featured flagship | `featured` | Off | Boolean | Sorts featured projects first and marks them in the grid. |
| Featured order | `featured_order` | 0 | Number, ≥ 0 | Secondary sort within featured/non-featured. |
| Ongoing | `is_ongoing` | Off | No end date allowed | Adds “· Ongoing”. |
| Confidential — never public | `is_confidential` | Off | Boolean | **Excludes the project from the public manager entirely**, even if published and approved. |
| Approved for publication | `approved` | Off | Boolean | Standard gate. |
| Status | `status` | `draft` | `draft` / `published` / `archived` | Standard gate. |
| Publish at | `publish_at` | blank → `null` | Standard gate; blank hides | Standard gate. |

A project is public only when: its own status is `published`, `approved` is true, `publish_at` is due, `is_confidential` is false, the parent profile is public, the site settings are public, and (for the list/detail endpoint) the portfolio view can resolve a public profile + settings.

### B5. Technologies

- Multi-select of all technologies for the profile.
- Selection is stored as an M2M.
- Only public, approved, due technologies are returned in the public payload, even if a draft technology is attached.
- Portfolio list technology filters only match public technologies.

### B6. Cover image

| Control | Behaviour |
| --- | --- |
| Media library | Choose a ready image. The chosen asset id is sent as `cover_asset_id` on save. |
| Remove cover | Sets `cover_asset_id` to `null`; saving removes the cover usage. |
| Requirements | The asset must be `ready` and an image. If the project is public at save time, the asset must also be public. |
| Public effect | Hero image on the case study, with alt/caption/credit from the media asset. |

Cover is stored as a `MediaUsage` with role `cover`, not as a `ProjectMedia` row. It does not appear automatically in the gallery.

### B7. Rich sections (nested)

Each row has:

| UI label | Field | Rule |
| --- | --- | --- |
| Kind | `kind` | `problem`, `solution`, `architecture`, `outcome`, `lessons`, `custom`. |
| Slug | `slug` | Required; unique per project. |
| Title | `title` | Required, 200. |
| Body | `body` | Required (non-blank). |
| Approved | `approved` | Boolean. |
| Published | `status` toggle | On → `published`, off → `draft`. |
| Position | auto | Rewritten from the row order on save. |

Behaviour and gotchas:

- Rows can be moved up/down or removed. Removing a row archives it (`_sync_sections` sets `status=archived`), it does not hard-delete.
- **The UI does not expose a section publish time.** A brand-new section is saved with `publish_at = null`. Because the public section manager requires the section's own `status=published`, `approved=true` **and** `publish_at` due, a newly added section stays invisible even when “Published” is checked. Existing sections retain their publish time because the form loads and re-sends it.
- New empty rows must be removed before saving: an empty slug/title/body fails validation.
- Section status `archived` is not selectable in the UI; only draft/published.

### B8. Outcome metrics (nested)

| UI label | Field | Rule |
| --- | --- | --- |
| Label | `label` | Required, 160; unique per project. |
| Value | `value` | Required, 160. |
| Evidence note | `evidence_note` | Required when **Claim approved for public display** is on. |
| Claim approved for public display | `claim_approved` | Public metrics require this to be true. |
| Position | auto | Row order. |

- A metric without `claim_approved` is stored but never public.
- Approving a claim with a blank evidence note fails validation (“An approved public claim requires an evidence note.”).
- Removing a metric row **hard-deletes** it on save (unlike sections).
- Duplicate labels in the same project fail on the unique constraint.

### B9. Links (nested)

| UI label | Field | Rule |
| --- | --- | --- |
| Label | `label` | Required, 120. |
| Kind | `kind` | `repository`, `demo`, `writeup`, `other`. |
| HTTP(S) URL | `url` | Required; HTTP or HTTPS; no embedded username/password. |
| Public link | `is_public` | Public links require this to be true. |
| Position | auto | Row order. |

- A link is public only when `is_public=true` **and** the parent project is public.
- Private links still exist in the admin payload; they are filtered out of the public detail serializer.
- Removing a link row hard-deletes it on save.
- `javascript:`, `data:`, credential-bearing URLs and non-HTTP schemes are rejected.

### B10. Gallery images (nested)

| UI label | Field | Rule |
| --- | --- | --- |
| Media library | `asset` | Required; must be a ready image. If the project is public at save time, the asset must be public. |
| Role | `role` | `cover`, `gallery`, `architecture`. |
| Caption | `caption` | Max 300. |
| Confidential screenshot — never public | `is_confidential` | Excludes the row from public output. |
| Position | auto | Row order. |

- Unique per `(project, asset, role)`.
- Removing a row hard-deletes the `ProjectMedia` link; the media asset itself remains in the library.
- Public output requires `is_confidential=false`, a public ready image asset, and a public parent project.
- The public case study renders these in the “Gallery” section; the `cover` role is just a label here, not the hero image (the hero comes from `cover_asset_id`/`MediaUsage role=cover`).
- The media library will refuse to delete an asset while it is referenced here.
- On save, completely empty gallery rows are dropped automatically before sending; invalid non-empty rows still fail validation.

## C. Save, preview and archive flow

### Save

1. The form compiles the project plus nested rows.
2. `POST /api/studio/portfolio-projects` for new projects, `PATCH /api/studio/portfolio-projects/{id}` for existing ones.
3. New projects send `profile`; edits send `expected_revision`.
4. `save_project` locks/validates the project, syncs technologies, sections, metrics, links, gallery and cover, and writes a `ContentAudit` event.
5. A stale revision returns `409` (“This project changed elsewhere. Reload before retrying.”).
6. On success the project reloads and the admin preview is fetched automatically.

Because the save is one transaction, a failure in any nested row leaves the whole project unchanged. This is safer than partial writes but makes the generic “Please check the submitted fields.” message frustrating: the actual culprit may be a single empty gallery row, a duplicate metric label or a month/day precision with no month/day.

### Preview

- **Preview** on a list row, **Refresh preview** in the form, or the automatic preview after save all call `GET /api/studio/portfolio/projects/{id}/preview`.
- It is an **admin preview**, not the public page. It shows title, category, summary, status, sections, metrics and a note.
- The caption in the UI says it “excludes private notes, unapproved claims, private links and confidential screenshots”. That statement is **not fully accurate**: the preview serializer returns all nested sections, all metrics and all links (it does not filter `is_public`, `claim_approved` or section status), and `private_note` is omitted only because it is not one of the serializer fields. Private assets are omitted because their URL is `null`. Treat the preview as an editorial convenience, not as a public-visibility check.
- The `GET` uses the normal Studio BFF timeout.

### Archive

- **Archive** on a project confirms, then `DELETE` with `expected_revision`.
- It sets `status=archived` and increments the revision. It does not delete the project or its children.
- Archived projects disappear from the public site but remain editable in Studio. Set status back to `draft`/`published` to restore.
- There is no permanent project delete in Studio.

## D. Public portfolio behaviour

### List (`GET /api/v1/public/portfolio`)

- Requires a public profile **and** public site settings (otherwise 404).
- Returns only public projects: published, approved, due, not confidential.
- Sorts by featured first, then featured order, then start year descending, then id.
- `categories` are the distinct categories of public projects.
- `technologies` are public technologies actually used by public projects.
- Optional `category` and `technology` query filters.
- Each project summary includes technology tags, cover, dates, classification, category, role and summary.

### Detail (`GET /api/v1/public/portfolio/<slug>`)

- Same parent visibility.
- Returns narrative fields plus only public sections, public metrics (`claim_approved`), public links (`is_public`), non-confidential public gallery images and up to four related public projects.
- Cover requires a public, ready image asset.
- A confidential project is never reachable, even by slug.

### Pages

- `/portfolio` shows a grid and filter UI; if the portfolio endpoint is unavailable it shows “No approved case studies are available right now.”
- `/portfolio/[slug]` renders the case study; unknown/unpublished/confidential slug → `notFound()` (404 page).
- “Related work” only includes other public, non-confidential projects.

## E. Filled-in example (fictional)

### Technology

| Field | Example |
| --- | --- |
| Name | `Django` |
| Slug | `django` |
| Position | `1` |
| Status / approved / publish time | `published` / on / due |

### Project

| Field | Example |
| --- | --- |
| Title | `Offline-first field survey app` |
| Slug | `offline-first-field-survey` |
| Category | `Civic technology` |
| Classification | `mobile_app` |
| Application category | `Data collection` |
| Operating system or platform | `Android` |
| Role | `Lead engineer` |
| Summary | `A mobile survey tool that keeps working without a connection.` |
| Problem | Field teams lost hours when connectivity dropped. |
| Solution | Local-first storage with conflict-aware sync. |
| Architecture | Queue-based sync, idempotent mutations, server reconciliation. |
| Outcomes | Pilot reduced data loss to zero across three regions. |
| Lessons | Offline UX is a product problem, not only a sync problem. |
| Private note | `Client name withheld until approval.` |
| Start precision / year | `year`, 2024 |
| End / ongoing | blank; Ongoing on |
| Technologies | `Django`, `PostgreSQL` (both public) |
| Featured / order | On, `1` |
| Confidential | Off |
| Approved / status / publish time | On / `published` / due |
| Cover | a public, ready image |
| Sections | Problem/Solution/Architecture/Outcome rows, each with slug, title, body and its publish time set through the API |
| Metrics | `Data loss: 0` with evidence note, claim approved |
| Links | `Repository`, `https://example.com/repo`, public |
| Gallery | one public, ready screenshot, role `gallery`, not confidential |
