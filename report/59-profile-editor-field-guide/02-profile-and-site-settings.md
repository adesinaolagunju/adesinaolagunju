# 02 — Profile list, profile detail and site settings

## A. Profile list (`/admin/profiles`)

### Create dialog fields

| Field | Required | Limit | Rules | Effect |
| --- | --- | --- | --- | --- |
| Display name | Yes | 150 characters | Cannot be blank | Public name everywhere; list title. |
| Slug | Yes | 120 characters | Letters, numbers, hyphens and underscores only; unique across all profiles and reserved historical slugs | URL/API key: `/profile`, `/about`, `/api/v1/public/profiles/<slug>`, `SITE_PROFILE_SLUG`. |

Creation behaviour:

- New profiles are always created as `status=draft`, `approved=false`, `publish_at=null`, `revision=1`, owned by the signed-in superuser.
- A `ProfileSlug` reservation is created for the initial slug.
- A `ContentAudit` event `created` is recorded.
- Duplicate/unavailable slug → `409`.
- Only display name and slug can be set here. Everything else is set on the detail page.

### List filters

| Control | Behaviour |
| --- | --- |
| Search | Backend `icontains` on `display_name` and `slug`, max 150 characters. |
| Status | Exact `draft`, `published` or `archived`; any other value returns a validation error. |
| Pagination | 20 per page, page number capped at 100000. |

Columns: Name (link), Slug, Status chip, Revision. There is no bulk action and no delete.

## B. Profile detail (`/admin/profiles/[id]`)

### B1. Identity and address fields

| # | UI label | Field | Required | Type / limit | Default | Backend validation | What it changes publicly |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Display name | `display_name` | Yes | Text, 150 | Existing value | `CharField(max_length=150)`, non-blank | Name in the header, page titles, JSON-LD, structured identity, homepage and public profile API. |
| 2 | Slug | `slug` | Yes | Text, 120, `[a-zA-Z0-9_-]+` | Existing value | `SlugField(max_length=120)`, unique | Public URL and API key. Changing it changes all public profile URLs. Old published slug is reserved and redirects. |
| 3 | Headline | `headline` | No | Text, 250 | Existing value | `CharField(max_length=250, allow_blank=True)` | Subtitle under the name on profile/about/home and in metadata descriptions. |
| 4 | Biography | `bio` | No | Multiline text, no model max | Existing value | `TextField(blank=True)`; request is capped at 64 KiB by the BFF | Long biography on the About/Profile pages and homepage. A non-empty bio also makes the “About” navigation item appear even with no identity sections. |

There is no “title” or “tagline” field beyond headline. There is no separate first/last name field. Public contact details (contact email, WhatsApp number, location) are managed in **Public site settings** on the profile detail page, each with its own “show publicly” switch (default off). Social links are managed from the Profile page via **Manage social links**.

### B2. Publication fields

| # | UI label | Field | Required | Values / default | Behaviour |
| --- | --- | --- | --- | --- | --- |
| 5 | Status | `status` | Yes | `draft` (default), `published`, `archived` | Only `published` can be public. `archived` hides the profile and all child content. Changing to archived from another state asks for confirmation. |
| 6 | Approved for publication | `approved` | No | Checkbox, default off | Must be checked before anything is public. Approval alone does not publish. |
| 7 | Publish at (your local time) | `publish_at` | No | `datetime-local`; blank becomes `null` | Must be non-null and `<= now` for visibility. A future value schedules it (request-time check, no background job). A blank value keeps it hidden. |
| — | Publish now | — | — | Link | Sets the local publish input to the current local time. It does not save; you must still press Save changes. |
| — | Revision | `revision` | Read-only | Integer | Increments on every profile save, portrait change and chapter reorder. Sent back as `expected_revision`. |

The page refuses to save when `status=published`, `approved=true` and the publish time is blank. It shows: “A published, approved profile needs a publish time. Choose ‘Publish now’ or set a date and time; otherwise the public site stays hidden.”

The backend does not itself require `publish_at` when status is published; it simply treats a null publish time as not visible. The client-side guard exists to prevent the confusing “published but hidden” state.

### B3. Timezone handling

- The browser input is interpreted in the browser’s local timezone.
- `toUtcDateTime` converts it with `new Date(value).toISOString()`.
- If the value has not changed from what was loaded, the original backend timestamp is sent back untouched. This avoids DST/rounding drift on no-op saves.
- Clearing the input sends `null`, which unpublishes immediately.

### B4. Save flow

1. The page sends `PATCH /api/studio/profiles/{id}` with display name, slug, headline, bio, status, approved, publish time and `expected_revision`.
2. The backend locks the profile row, compares `revision`, applies only the supported fields, increments the revision, validates and saves.
3. The updated profile is returned and the form is reset to the returned values.
4. A `ContentAudit` event `updated` is recorded.
5. A stale revision or a slug collision returns `409`; the page tells you to reload before retrying and warns that unsaved edits will be lost.
6. A successful write triggers the BFF’s public revalidation hook.

### B5. Slug-change behaviour

- Slugs are unique across `SiteProfile.slug` and the `ProfileSlug` reservation table.
- When a profile that is currently public changes slug, the old slug is marked `ever_published=True` and retained.
- A request to an old `ever_published` slug redirects to the current slug with `Cache-Control: no-store`.
- If the old slug was never published, the reservation is deleted when the slug changes.
- Reusing another profile’s slug, or a reserved historical slug, is a `409`.
- Changing the slug means the deployment environment’s `SITE_PROFILE_SLUG` may no longer match. Update the environment variable and redeploy if the public site is configured by slug.

### B6. Editorial portrait

| Control | Behaviour |
| --- | --- |
| Media library | Opens the shared media dialog. Choosing an asset immediately updates the portrait; there is no separate Save for the portrait. |
| Remove portrait | Confirms, then removes the portrait usage. |
| Selection rule | The asset must be `visibility=public` and `upload_status=ready`. Private or failed assets are rejected with “Choose a ready public image for the public portrait.” |
| Conflict rule | The profile must have no unsaved edits. Otherwise: “Save or discard profile edits before changing the portrait.” |
| Revision | The portrait request sends `expected_revision`, deletes any existing portrait usage, creates the new one and increments the profile revision. |
| Public effect | The stored portrait usage is returned by the public identity API and shown on profile/about pages and the homepage. |

The portrait is stored as a `MediaUsage` with content type `core.siteprofile`, role `portrait`. There is no alt text field on the portrait itself; the media asset’s alt text is used.

### B7. Public effects summary

| Field | Public profile/about | Homepage | Metadata / structured data | Navigation |
| --- | --- | --- | --- | --- |
| Display name | Yes | Yes | Yes | — |
| Slug | URL/API key | — | Canonical URLs | — |
| Headline | Yes | Yes | Description fallback | — |
| Bio | Yes | Yes | Description | Adds “About” when non-empty |
| Portrait | Yes | Yes | Image | — |
| Status/approved/publish time | Gate for all of the above | Gate | — | Gate |
| Show social links (settings) | Contact/social links | — | — | — |
| Show resume (settings) | Résumé link | — | — | Adds “Résumé” when other public content exists |

## C. Site settings panel (same profile-detail page)

Site settings are a separate one-to-one record per profile. They are created the first time you save them; the GET returns `exists:false` with defaults until then.

| UI label | Field | Required | Default | Rules | Public effect |
| --- | --- | --- | --- | --- | --- |
| Status | `status` | Yes | `draft` | `draft`, `published`, `archived` | Site settings must be public for identity, career, portfolio, social links and the site identity endpoint. |
| Approved for publication | `approved` | No | Off | Checkbox | Same gate. |
| Publish at (your local time) | `publish_at` | No | `null` | Must be due for visibility; blank hides | Same gate. “Publish now” sets the input to now. |
| Show public social links | `show_social_links` | No | On (`true`) | Checkbox | When off, social links are excluded from public responses even if each link is otherwise public. |
| Publish résumé and PDF | `show_resume` | No | Off (`false`) | Checkbox | Permits `/api/v1/public/resume/<slug>` and the PDF whenever the profile and settings are public; the menu adds a Résumé link only when other public content makes it useful. |
| Contact email | `contact_email` | No | `""` | Email, max 254 | Public contact only when profile/settings public and `show_contact_email` is on. |
| Show contact email publicly | `show_contact_email` | No | Off (`false`) | Checkbox | Independent show switch. |
| WhatsApp number | `whatsapp_number` | No | `""` | International digits format, max 20 (e.g. `+2348012345678`) | Public WhatsApp link only when profile/settings public and `show_whatsapp` is on. |
| Show WhatsApp publicly | `show_whatsapp` | No | Off (`false`) | Checkbox | Independent show switch. |
| Location | `location` | No | `""` | Text, max 200 | Public location only when profile/settings public and `show_location` is on. |
| Show location publicly | `show_location` | No | Off (`false`) | Checkbox | Independent show switch. |

Social links are managed on a separate page: **Manage social links** from the Profile page (`/admin/profiles/[id]/social-links`). Social links support CRUD, archive (no delete), label, http/https URL, position, status, approved, publish_at. Public exposure requires profile+settings public and `show_social_links` enabled.

### C1. Save flow

1. Load: `GET /api/studio/profiles/{id}?view=settings`.
2. Save: `POST /api/studio/profiles/{id}?operation=settings` with `expected_revision`, status, approved, publish time, show social links, show resume.
3. If the record does not exist, `expected_revision` must be `null`; the backend creates it.
4. If it exists, `expected_revision` must equal the current revision; otherwise `409`.
5. Saving is blocked while the profile form has unsaved edits.
6. Archiving settings from a non-archived state asks for confirmation (“Public identity pages will be hidden.”).
7. The page refuses to save `published + approved + blank publish time`.

### C2. Why the site can look empty even when content is published

Public identity and career endpoints require the site settings record to exist **and** be public. If you publish the profile but never create/publish site settings:

- the profile may still appear in the profile API;
- `/api/v1/public/site-settings/<slug>` and `/api/v1/public/identity/<slug>` return 404;
- the public About/Profile pages show the “information is not available right now” state;
- social links stay hidden.

This is the most common cause of “I published it but the site is blank”. Check the site settings section on the profile detail page.

### C3. Social links

- Social links are not edited on this profile page. They are separate `SocialLink` records with label, URL, position and their own publication fields.
- A social link is public only when the link, profile and site settings are all published/approved/due **and** `show_social_links` is on.
- The public contact page lists them; if none and no email/WhatsApp, it says “No additional public contact details are available.”

### C4. Résumé rule

The résumé navigation item appears when `show_resume` is on **and** other public content exists. The career payload counts experience, education, skill groups and credentials; the site menu also counts public writing. Portfolio alone does not add the résumé item.

The resume endpoint additionally requires `show_resume` to be on; otherwise it returns 404. When the flag is on, the endpoint returns the career payload even if it is empty.

## D. Filled-in example (fictional)

This example is intentionally generic; it is not the owner’s production data.

| Field | Example value | Why |
| --- | --- | --- |
| Display name | `Alex Example` | Public name. |
| Slug | `alex-example` | Letters and hyphens only; stable URL. |
| Headline | `Software engineer and writer` | 250-character limit. |
| Biography | A few short paragraphs about work, interests and background. | No model limit, but keep the request under 64 KiB. |
| Status | `draft` while editing; `published` when ready. | Only published can be public. |
| Approved | Unchecked until reviewed; checked when ready. | Approval is a deliberate second step. |
| Publish at | Blank while editing; “Publish now” at launch. | Blank = hidden. |
| Portrait | A public, ready headshot from the media library. | Private assets are rejected. |
| Site settings status | `draft` → `published`. | Required for public identity pages. |
| Show social links | On, if the links should appear. | Off hides them even if public. |
| Show resume | On only if a résumé should be offered. | Requires visible career content. |
