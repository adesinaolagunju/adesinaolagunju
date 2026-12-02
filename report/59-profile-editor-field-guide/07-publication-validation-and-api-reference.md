# 07 — Publication, validation and API reference

This chapter is the reference for *why* something is or is not visible, and for the exact limits the editors enforce. It applies to every profile-editor screen.

## 1. The publication gate

A record is public only when **all applicable conditions** are true. There is no background publisher and no scheduled job: the check happens at request time.

### Gate matrix

| Content | Own gate | Parent profile | Site settings | Extra conditions |
| --- | --- | --- | --- | --- |
| Profile | `status=published`, `approved=true`, `publish_at<=now` | — | — | — |
| Site settings | own gate | profile public | — | One-to-one record must exist. |
| Social link | own gate | profile public | settings public **and** `show_social_links=true` | Archived links never public. |
| Public contact email | — | profile public | settings public **and** `show_contact_email=true` | Field must be non-empty. |
| Public WhatsApp | — | profile public | settings public **and** `show_whatsapp=true` | Field must be non-empty. |
| Public location | — | profile public | settings public **and** `show_location=true` | Field must be non-empty. |
| Identity section | own gate | profile public | settings public (the identity endpoint returns 404 without them) | `is_private=false`. |
| Education / experience / skill group / skill / credential | own gate | profile public | settings public (the career endpoint returns 404 without them) | Related organization/skills must themselves be public for names/tags to appear. |
| Resume / résumé PDF | — | profile public | settings public **and** `show_resume=true` | The endpoint returns the career payload even when it is empty. The menu only links the résumé when some other public content makes it useful. |
| Project | own gate | profile public | settings public (the portfolio endpoint returns 404 without them) | `is_confidential=false`. |
| Project section | own gate | project public | settings public | — |
| Project metric | — | project public | settings public | `claim_approved=true`. |
| Project link | — | project public | settings public | `is_public=true`. |
| Project gallery image | — | project public | settings public | `is_confidential=false`; asset public, ready, image. |
| Project cover | — | project public | settings public | Asset public, ready, image. |
| Technology | own gate | profile public | — | Only rendered inside a public project if the technology is public. |
| Media asset | — | — | — | `visibility=public`, `upload_status=ready`, valid Cloudinary id/format. |

“Own gate” always means:

```text
status == "published"
AND approved == true
AND publish_at is not null
AND publish_at <= now
```

`status=published` plus `approved=true` plus a blank `publish_at` is **hidden**, not published. The profile and site-settings forms block that combination in the browser; the other editors do not, but the backend still treats it as hidden.

### Why the whole site can look empty

Public identity, career and portfolio endpoints first resolve a public profile **and** public site settings. If either is missing:

- `/api/v1/public/identity/<slug>` → `404`
- `/api/v1/public/career/<slug>` → `404`
- `/api/v1/public/portfolio` → `404`
- `/api/v1/public/site-settings/<slug>` → `404`
- the public pages show “This information is not available right now.” or “This section is not available right now.”

This is the most common “I published it but nothing shows” cause. Check the **Public site settings** panel on the profile detail page, not just the profile.

## 2. Status, approval and publish time

| Value | Meaning | Effect |
| --- | --- | --- |
| `draft` | Work in progress. | Never public. |
| `published` | Intended to be public. | Public only if approved, due and parents are public. |
| `archived` | Soft-deleted / retired. | Never public; still listed and editable in Studio. |
| `approved=true` | Editorial approval. | Required for public visibility; not sufficient alone. |
| `approved=false` | Not approved. | Hidden even if status is published and the time is due. |
| `publish_at=null` | No publication time. | Hidden. |
| `publish_at>now` | Scheduled. | Hidden until the request time passes it; no worker is involved. |
| `publish_at<=now` | Due. | Eligible, subject to the other gates. |
| `is_private` (identity) | Keep private. | Hidden even if published/approved/due. |
| `is_confidential` (experience) | Redact publicly. | Entry still visible but identifying fields stripped. |
| `is_confidential` (project) | Never public. | Project excluded entirely. |
| `is_confidential` (gallery image) | Never public. | Image excluded from the public gallery. |

### Timezone behaviour

- All `datetime-local` inputs are interpreted in the **browser's local timezone**.
- `toLocalDateTime` converts a stored UTC timestamp into the browser-local input value.
- `toUtcDateTime` converts the input back to UTC with `new Date(value).toISOString()`.
- If the value has not changed from what was loaded, the original backend timestamp is sent back unchanged, avoiding DST/rounding drift on no-op saves.
- Clearing the input sends `null`, which unpublishes immediately.
- Identity and career calendar dates have **no timezone**; they are dates, not timestamps.

## 3. Revisions and concurrency

- `revision` starts at `1` and increments on every mutation that goes through the Studio service layer.
- The client must send `expected_revision` for:
  - profile `PATCH`
  - identity `PATCH` / `DELETE` / reorder
  - career `PATCH` / `DELETE`
  - project `PATCH` / `DELETE`
  - technology `PATCH` / `DELETE`
  - site settings update (and `null` when creating the settings record)
- A mismatch returns `409`. The page shows a reload-before-retry message and warns that unsaved edits will be lost.
- A slug collision also returns `409`.
- Profile revision increments on a normal save and a portrait change.
- Identity revision increments on save, archive, restore and reorder.
- Career revision increments on save and archive.
- Project revision increments on save and archive; nested sections also have their own revision and are incremented on every project save. Media asset revision increments on metadata edits.
- Metrics, links and gallery rows are not revisioned.
- Identity reorder requires the **complete** section list for that profile and kind, each with its current revision, exactly once. Missing, extra, duplicate or stale entries return `409`.

## 4. Slug rules

| Record | Uniqueness | Max | Notes |
| --- | --- | --- | --- |
| Profile | Global, plus a `ProfileSlug` reservation table | 120 | Creation reserves the slug. A published profile's old slug is retained with `ever_published=true` and redirects to the current slug. Reusing another profile's slug or a reserved historical slug returns `409`. |
| Identity section | Per `(profile, kind)` | 120 | The same anchor may exist under different kinds. |
| Career organization / education / experience / skill group / skill / credential | Per `(profile, slug)` | 120 | Child slugs are independent of each other. |
| Project | Per `(profile, slug)` | 120 | Public URL is `/portfolio/<slug>`. |
| Project section | Per `(project, slug)` | 120 | — |
| Technology | Per `(profile, slug)` | 120 | — |
| Project metric | Per `(project, label)` | — | Label uniqueness, not slug. |
| Project media | Per `(project, asset, role)` | — | — |

The UI pattern is `[a-zA-Z0-9_-]+`. Slugs are **not** auto-generated in Studio (except credential import, which falls back to `slugify(title)`). URL matching is case-sensitive; prefer lowercase.

Changing the profile slug changes public profile URLs and the value expected by `SITE_PROFILE_SLUG`. Update the environment variable and redeploy if the public site resolves the profile by slug.

## 5. Archive versus delete

| Record | “Delete” action | Reversible? | Hard delete? |
| --- | --- | --- | --- |
| Profile | Set status `archived` | Yes, edit status | No |
| Site settings | Set status `archived` | Yes | No |
| Identity section | Status `archived` | Yes | No |
| Career entry | Status `archived` | Yes | No |
| Project | Status `archived` | Yes | No |
| Project section removed from the form | Status `archived` on save | Yes, re-add/edit through API | No |
| Project metric removed from the form | Deleted on save | No | Yes |
| Project link removed from the form | Deleted on save | No | Yes |
| Project gallery row removed from the form | Deleted on save | No | Yes |
| Technology | API `DELETE` archives it; **no UI control** | Yes, edit status | No |
| Media asset | Delete only when `usage_count=0` | No | Yes, plus Cloudinary delete |

“Archived” rows still appear in Studio lists. Restore by editing the record and setting status back to `draft` or `published`. There is no bulk delete and no permanent content delete in Studio.

## 6. Date precision rules

Applies to career dates, identity milestones and project dates.

| Precision | Year | Month | Day | Additional rule |
| --- | --- | --- | --- | --- |
| `""` (undated) | must be null | must be null | must be null | — |
| `year` | required, 1–9999 | must be null | must be null | — |
| `month` | required, 1–9999 | required, 1–12 | must be null | — |
| `day` | required, 1–9999 | required, 1–12 | required, 1–31 | Must form a real calendar date (leap years included). |

Additional rules:

- Education and experience require a start precision.
- Credentials require an issued precision.
- Projects may be undated.
- Identity dates are allowed **only** for `kind=milestone`.
- `is_current` / `is_ongoing` forbids any end date.
- End must not precede start; expiry must not precede issue.
- Public sorting expands partial dates: year start → 1 January; year end → 31 December; month end → last day of the month.

## 7. URL rules

- Accepted schemes: `http` and `https` only.
- Hostname required.
- Embedded usernames/passwords are rejected.
- `javascript:`, `data:`, protocol-relative and relative URLs are rejected.
- Max 500 characters for model URL fields.
- Project link URLs are required; education/experience/credential verified URLs and organization websites are optional.
- Public serializers re-check URLs before rendering them.

## 8. Field length reference

### Profile and settings

| Model | Field | Limit |
| --- | --- | --- |
| SiteProfile | `display_name` | 150 |
| SiteProfile | `slug` | 120 |
| SiteProfile | `headline` | 250 |
| SiteProfile | `bio` | unbounded (request capped at 64 KiB) |
| SiteProfile | `status` | 12 |
| SiteSettings | `show_social_links`, `show_resume`, `show_contact_email`, `show_whatsapp`, `show_location` | boolean |
| SiteSettings | `contact_email` | 254 |
| SiteSettings | `whatsapp_number` | 20 |
| SiteSettings | `location` | 200 |

### Identity

| Field | Limit |
| --- | --- |
| `kind` | 20 |
| `slug` | 120 |
| `title` | 200 |
| `body` | unbounded |
| `position` | non-negative integer |
| `source_note` | unbounded |
| `date_precision` | 5 |
| `year` / `month` / `day` | small integers |

### Career

| Model | Field | Limit |
| --- | --- | --- |
| CareerOrganization | `name` | 200 |
| CareerOrganization | `slug` | 120 |
| CareerOrganization | `website` | 500 |
| Education | `organization_name` | 200 |
| Education | `degree` | 200 |
| Education | `field_of_study` | 200 |
| Education | `location` | 200 |
| Education | `verified_url` | 500 |
| Education / Experience / Credential | `achievements` | 20 items × 500 chars |
| Experience | `role` | 200 |
| Experience | `employment_type` | 80 |
| Experience | `location` | 200 |
| SkillGroup | `name` | 160 |
| Skill | `name` | 160 |
| Credential | `title` | 200 |
| Credential | `issuer_name` | 200 |
| Credential | `credential_id` | 200 |
| Credential | `credential_type` | 80 |
| Credential | `verified_url` | 500 |

### Portfolio

| Model | Field | Limit |
| --- | --- | --- |
| Technology | `name` | 160 |
| Project | `title` | 200 |
| Project | `slug` | 120 |
| Project | `category` | 100 |
| Project | `classification` | 20 |
| Project | `application_category` | 120 |
| Project | `operating_system` | 120 |
| Project | `role` | 200 |
| Project | `summary` / narrative / `private_note` | unbounded |
| ProjectSection | `kind` | 20 |
| ProjectSection | `slug` | 120 |
| ProjectSection | `title` | 200 |
| ProjectSection | `body` | required |
| ProjectMetric | `label` | 160 |
| ProjectMetric | `value` | 160 |
| ProjectLink | `label` | 120 |
| ProjectLink | `url` | 500 |
| ProjectMedia | `caption` | 300 |

### Media

| Field | Limit |
| --- | --- |
| `alt` | 250, required |
| `caption` | 500 |
| `credit` | 250 |
| `public_id` | 200 |
| `format` | 10 |
| `visibility` | 10 |
| `focal_x`, `focal_y` | 0.0–1.0 |
| File | ≤ 8 MiB, ≤ 10,000 px/side, ≤ 20 MP, single frame, JPEG/PNG/WebP |

## 9. API reference

All admin endpoints require an active Django superuser. Public endpoints are anonymous.

### Public endpoints used by the public pages

| Method | Path | Returns / notes |
| --- | --- | --- |
| GET | `/api/v1/public/profiles` | Public profile list; optional `search` on name/headline. |
| GET | `/api/v1/public/profiles/<slug>` | Public profile, settings and social links; redirects an old published slug. |
| GET | `/api/v1/public/site-settings/<slug>` | Public site identity: name, headline, navigation, social links, media, flags. |
| GET | `/api/v1/public/identity/<slug>` | Public identity: display name, headline, bio, portrait, sections. 404 without public settings. |
| GET | `/api/v1/public/career/<slug>` | Public experiences, education, skill groups, credentials, navigation. 404 without public settings. |
| GET | `/api/v1/public/resume/<slug>` | Same career payload; requires `show_resume`. |
| GET | `/api/v1/public/resume/<slug>/pdf` | Generated PDF; requires `show_resume`. |
| GET | `/api/v1/public/portfolio` | Public portfolio list; `category` and `technology` filters. 404 without public settings. |
| GET | `/api/v1/public/portfolio/<slug>` | Public case study; 404 if not public/confidential. |
| GET | `/api/v1/public/homepage` | Homepage aggregate. |
| GET | `/api/v1/public/structured-identity/<slug>` | JSON-LD identity. |
| GET | `/api/v1/public/discovery/<slug>` | Sitemap/discovery data. |
| GET | `/api/v1/health/live` | Liveness; performs a best-effort `SELECT 1` and always returns `200`. |
| GET | `/api/v1/health/ready` | Readiness; strict `SELECT 1`. |

### Studio endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/admin/profiles` | Profile list; `page`, `status`, `search`. 20 per page. |
| POST | `/api/v1/admin/profiles` | Create a draft profile (`display_name`, `slug`; also accepts optional headline/bio). |
| GET | `/api/v1/admin/profiles/<pk>` | Profile detail for Studio. |
| PATCH | `/api/v1/admin/profiles/<pk>` | Update profile; requires `expected_revision`. |
| POST | `/api/v1/admin/profiles/<pk>/portrait` | Set/remove portrait; `{asset_id, expected_revision}`. |
| GET | `/api/v1/admin/profiles/<pk>/settings` | Site settings (or defaults with `exists:false`). |
| POST | `/api/v1/admin/profiles/<pk>/settings` | Create/update site settings; `expected_revision` null on create. |
| GET | `/api/v1/admin/identity?profile=<pk>` | Identity sections for one profile. |
| POST | `/api/v1/admin/identity` | Create a section. |
| GET | `/api/v1/admin/identity/<pk>` | Section detail. |
| PATCH | `/api/v1/admin/identity/<pk>` | Update; forbids `profile` and `kind`; requires `expected_revision`. |
| DELETE | `/api/v1/admin/identity/<pk>` | Archive; requires `expected_revision`. |
| POST | `/api/v1/admin/identity/reorder` | Complete section list for a profile+kind with revisions (`{profile, kind, items}`; legacy chapters payload accepted). |
| GET | `/api/v1/admin/career/<resource>?profile=<pk>` | List a career resource. |
| POST | `/api/v1/admin/career/<resource>` | Create an entry. |
| GET | `/api/v1/admin/career/<resource>/<pk>` | Entry detail. |
| PATCH | `/api/v1/admin/career/<resource>/<pk>` | Update; requires `expected_revision`; forbids changing `profile`. |
| DELETE | `/api/v1/admin/career/<resource>/<pk>` | Archive; requires `expected_revision`. |
| POST | `/api/v1/admin/career/credentials/import` | `{profile, credentials, dry_run}`. |
| GET | `/api/v1/admin/portfolio/projects?profile=<pk>` | Project list with nested rows. |
| POST | `/api/v1/admin/portfolio/projects` | Create a project with nested rows. |
| GET | `/api/v1/admin/portfolio/projects/<pk>` | Project detail. |
| PATCH | `/api/v1/admin/portfolio/projects/<pk>` | Update; requires `expected_revision`. |
| DELETE | `/api/v1/admin/portfolio/projects/<pk>` | Archive; requires `expected_revision`. |
| GET | `/api/v1/admin/portfolio/projects/<pk>/preview` | Admin preview payload. |
| GET | `/api/v1/admin/portfolio/technologies?profile=<pk>` | Technology list. |
| POST | `/api/v1/admin/portfolio/technologies` | Create a technology. |
| PATCH | `/api/v1/admin/portfolio/technologies/<pk>` | Update; requires `expected_revision`. |
| DELETE | `/api/v1/admin/portfolio/technologies/<pk>` | Archive; requires `expected_revision`. Studio UI has Archive button. |
| GET | `/api/v1/admin/media` | Media list; paginated (`page`, `page_size`), `visibility`, `search`; includes references and revision. |
| POST | `/api/v1/admin/media` | Multipart upload. |
| PATCH | `/api/v1/admin/media/<pk>` | Edit metadata (alt/caption/credit/focal_x/focal_y); requires `expected_revision`; visibility changes rejected. |
| DELETE | `/api/v1/admin/media/<pk>` | Delete an unreferenced asset. |

`<resource>` is one of `organizations`, `education`, `experiences`, `skill-groups`, `skills`, `credentials`.

### Browser-facing BFF

The browser never calls the backend directly for Studio writes. See `01-routes-access-and-flows.md` for the full BFF → backend map. Key points:

- Exact Origin check, CSRF token, JSON content type.
- 64 KiB request cap for Studio JSON; 9 MiB cap for media proxy bodies.
- `Cache-Control: private, no-store`.
- `STUDIO_UPSTREAM_TIMEOUT_MS` defaults to 30 s and is clamped to 1–120 s.
- `BACKEND_URL` is used for Studio/preview; `PUBLIC_BACKEND_URL` for public reads and media.

## 10. Error reference

The backend deliberately returns short, generic messages. The BFF normalises them further.

| Status | Where it comes from | What the editor shows |
| --- | --- | --- |
| `400` | Serializer/model validation | “Please check the submitted fields.” |
| `401` | Missing/expired admin session (after one refresh attempt) | “Sign in required.” |
| `403` | BFF origin/CSRF rejection | “Request rejected.” (mapped to 401 in Studio responses) |
| `404` | Missing record, or a public resource that is not public | “Content not found.” / page-level “not available” state |
| `409` | Stale revision, slug collision, duplicate media, asset in use | “This content changed or the slug is unavailable.” / “This image already exists.” / “This asset is in use.” |
| `429` | Login rate limit | Login page message |
| `502` | BFF received a non-object response | “Studio unavailable.” / “Media library unavailable.” |
| `503` | Backend/network timeout, Cloudinary failure, or upstream 5xx | “Studio unavailable.” / “Media library unavailable.” |

Because most field validation collapses into `400`, the message rarely names the offending field. Use this guide's limits, or call the backend directly in a development environment to see the detailed serializer error.

## 11. Caching, audit and invalidation

- Studio responses: `private, no-store`.
- Public API responses used by the editors: `no-store`.
- Admin pages: `robots: noindex, nofollow, nocache`.
- Every create/update/archive writes a `ContentAudit` event with actor, profile, revision, entity type and entity id.
- Portrait changes write `portrait_updated`.
- Identity reorder writes `reordered` only for sections whose position actually changed.
- `Publication.save()` records a `PublicationInvalidationEvent` when a record was or becomes publicly relevant (status published, approved, due, not private/confidential, valid media). This is durable intent for cache invalidation; it does not store content.
- Successful BFF writes call `revalidatePublicAfterWrite`.

## 12. Security and privacy notes

- Backend authorization is authoritative. Hiding a button is not access control.
- Only active superusers can use Studio endpoints.
- There is no public signup and no password reset.
- Public endpoints return only fields intended for public display.
- `source_note`, `confidential_note`, `private_note` and media metadata that is not public are never included in public responses.
- Confidential experiences are redacted, not hidden; confidential projects and gallery images are excluded entirely.
- Public media is directly addressable at its Cloudinary URL. Private media is delivered as an authenticated Cloudinary asset and returns no public URL.
- Never upload secrets, identity documents or client material as public media.
