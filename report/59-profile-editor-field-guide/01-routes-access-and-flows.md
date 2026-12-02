# 01 — Routes, access and interaction flows

## Access model

- Only an active Django **superuser** can use the admin/Studio endpoints. The backend checks this on every protected view; hiding a button in the browser is not access control.
- `/admin` is the sign-in page. It has no public signup and no password-reset flow.
- After sign-in, the browser holds an `admin_access` cookie. The same-origin BFF forwards it to the backend with the internal auth header. If a Studio request returns `401`, `studioRequest` attempts one token refresh and retries once.
- Admin pages set `robots: noindex, nofollow, nocache` in `app/(admin)/admin/layout.tsx`.
- Studio responses are marked `private, no-store`.

## Route-by-route behaviour

### `/admin` — sign-in

Fields: username, password, optional authenticator/recovery code. On success it redirects to `/admin/dashboard`. Errors are deliberately generic (“Unable to sign in…”) except rate limiting (429) and service unavailability (503/504).

### `/admin/profiles` — profile list

- Breadcrumbs: Studio → Profiles.
- Search box: filters by display name or slug (backend substring match).
- Status filter: all, draft, published, archived.
- Table columns: Name (link to detail), Slug, Status, Revision.
- Pagination: 20 per page, Previous/Next and “Page N · total”.
- “New profile” opens a modal with only two fields:
  - **Display name** — required, max 150.
  - **Slug** — required, max 120, pattern `[a-zA-Z0-9_-]+`, hint “Letters, numbers, hyphens and underscores.”
- “Create draft” sends `POST /api/studio/profiles` with `{display_name, slug}`. The new profile starts as `draft`, `approved=false`, `publish_at=null`, `revision=1`.
- A duplicate slug returns `409` (“This content changed or the slug is unavailable.” in the BFF wording).
- There is no delete button. Profiles are archived by changing status on the detail page.
- The modal warns before discarding typed name/slug.

### `/admin/profiles/[id]` — profile detail

- Loads `GET /api/studio/profiles/{id}`.
- Header: display name, status chip, “Revision N”, and links to Manage identity, Manage career, Manage portfolio and Preview.
- Main form: display name, slug, headline, biography, status, approved checkbox, publish time, “Publish now”, Save changes.
- Editorial portrait section: Media library picker and Remove portrait.
- Public site settings section: status, approved, show social links, resume, publish time, contact email/WhatsApp/location with independent “show publicly” switches (default off), “Publish now”, Save site settings.
- **Manage social links** opens `/admin/profiles/[id]/social-links` for SocialLink CRUD/archive (no delete).
- The profile form and the site-settings form are separate requests. Portrait is a third separate request.
- Portrait and site-settings changes are blocked while the profile form has unsaved edits; the page asks you to save or discard them first.
- If the profile loads with an error, a Reload profile button appears and warns before discarding dirty edits.

### `/admin/profiles/[id]/identity` — identity editor

- Loads `GET /api/studio/identity?profile={id}`.
- Two columns: a list of sections (left) and the selected/new section form (right).
- “New section” clears the form. Selecting an existing section loads it.
- The list shows title, kind, status and “private/shareable”.
- Every kind has Move up/Move down controls, scoped within that kind. Every row has Archive and Restore for archived sections. Rows show public page and a warning when published but private.
- The form has a disabled kind selector when editing, title, anchor slug, text, milestone date fields, private source note, “Keep this section private”, status, approval, publish time, Save section.
- Switching sections, switching resource-like state, or leaving the page warns about unsaved changes.

### `/admin/profiles/[id]/career` — career editor

- A client component (`CareerEditor`) with tabs: Organizations, Education, Experience, Skill groups, Skills, Certifications, Import.
- Loads the current resource with `GET /api/studio/career-{resource}?profile={id}`, plus organizations, skill groups and skills for the selectors.
- Left column: entries with status chip, revision, confidential/overlap notes and Archive.
- Right column: “New private entry” or “Edit entry” form.
- Each resource has its own field set (documented in `04-career-editor.md`).
- The Import tab is not a separate screen; it switches to the Certifications tab and scrolls the import panel into the same view.
- Save sends `POST` for new entries and `PATCH` for existing entries, always including status, approval and publish time.
- Archive sends `DELETE` with `expected_revision`.

### `/admin/profiles/[id]/portfolio` — portfolio editor

- Tabs: Case studies and Technologies.
- Case-studies tab: project list (title, status, revision, confidential/featured markers, Preview and Archive) and a long project form with nested sections, metrics, links and gallery images.
- Technologies tab: technology list and a small form (name, slug, position, status, approved, publish time).
- Saving a project refreshes the list and immediately loads the admin preview.
- The project form has a Refresh preview button.
- Technologies can be created, edited, and archived via the Archive button (confirmation + revision check).
- Completely empty nested rows are dropped automatically on save; invalid non-empty nested rows still fail validation.

### `/admin/preview/[id]` — private admin preview

- A server component outside the `(studio)` layout, so it does not get the Studio shell navigation.
- Requires the `admin_access` cookie and internal auth; otherwise shows a sign-in required message.
- Uses admin-only preview endpoint `GET /api/v1/admin/profiles/{id}?view=preview` via BFF with `cache: no-store`, `private, no-store`, `robots noindex/nofollow/nocache`, and `dynamic='force-dynamic'`.
- Clearly labelled **“Preview — not public”**. Renders profile/about/identity, career summary, and portfolio list using shared public components in preview mode, including unpublished drafts.
- Excludes private source notes, confidential/redacted career items, and confidential/archived portfolio items as defined by preview payload.
- Timeout raised to 15s; unavailable/expired-session states include a **Retry preview** link.

## BFF and API plumbing

All Studio calls go through same-origin Next.js route handlers. The browser never calls the backend directly for Studio writes.

- Resource names are allowlisted in `frontend/lib/studio-allowlist.ts`; an arbitrary path cannot be supplied by the client.
- Mutations require an exact Origin check, a CSRF token from `/api/admin/csrf`, and a JSON content type. Bodies are capped at 64 KiB (media upload has its own cap).
- Responses are `private, no-store`.
- `STUDIO_UPSTREAM_TIMEOUT_MS` controls the BFF timeout: default 30 s, clamped between 1 s and 120 s.
- `BACKEND_URL` is used for Studio/preview. Public reads use `PUBLIC_BACKEND_URL` and `PUBLIC_UPSTREAM_TIMEOUT_MS`.

### BFF → backend map

| Browser call | Backend target |
| --- | --- |
| `GET /api/studio/profiles` | `GET /api/v1/admin/profiles` |
| `POST /api/studio/profiles` | `POST /api/v1/admin/profiles` |
| `GET /api/studio/profiles/{id}` | `GET /api/v1/admin/profiles/{id}` |
| `PATCH /api/studio/profiles/{id}` | `PATCH /api/v1/admin/profiles/{id}` |
| `POST /api/studio/profiles/{id}` | `POST /api/v1/admin/profiles/{id}/portrait` |
| `GET /api/studio/profiles/{id}?view=settings` | `GET /api/v1/admin/profiles/{id}/settings` |
| `POST /api/studio/profiles/{id}?operation=settings` | `POST /api/v1/admin/profiles/{id}/settings` |
| `GET/POST /api/studio/identity` | `GET/POST /api/v1/admin/identity` |
| `GET/PATCH/DELETE /api/studio/identity/{id}` | `GET/PATCH/DELETE /api/v1/admin/identity/{id}` |
| `POST /api/studio/identity/reorder` | `POST /api/v1/admin/identity/reorder` |
| `GET/POST /api/studio/career-{resource}` | `GET/POST /api/v1/admin/career/{resource}` |
| `GET/PATCH/DELETE /api/studio/career-{resource}/{id}` | `GET/PATCH/DELETE /api/v1/admin/career/{resource}/{id}` |
| `POST /api/studio/career/import` | `POST /api/v1/admin/career/credentials/import` |
| `GET/POST /api/studio/portfolio-projects` | `GET/POST /api/v1/admin/portfolio/projects` |
| `GET/PATCH/DELETE /api/studio/portfolio-projects/{id}` | `GET/PATCH/DELETE /api/v1/admin/portfolio/projects/{id}` |
| `GET /api/studio/portfolio/projects/{id}/preview` | `GET /api/v1/admin/portfolio/projects/{id}/preview` |
| `GET/POST /api/studio/portfolio-technologies` | `GET/POST /api/v1/admin/portfolio/technologies` |
| `PATCH/DELETE /api/studio/portfolio-technologies/{id}` | `PATCH/DELETE /api/v1/admin/portfolio/technologies/{id}` |
| `GET /api/media` | `GET /api/v1/admin/media` |
| `POST /api/media` | `POST /api/v1/admin/media` |
| `DELETE /api/media/{id}` | `DELETE /api/v1/admin/media/{id}` |

## Error messages you will actually see

The backend deliberately returns a generic error envelope (`Invalid request.`, `Resource not found.`, etc.). The BFF then normalises the status into a short message:

| Status | BFF message |
| --- | --- |
| 400 | “Please check the submitted fields.” |
| 401 | “Sign in required.” |
| 404 | “Content not found.” |
| 409 | “This content changed or the slug is unavailable.” |
| 503 | “Studio unavailable.” |

The pages sometimes replace the 409 message with something more specific, for example “This profile changed elsewhere or the slug is unavailable. Reload before retrying; unsaved edits will be lost.”

Media has its own messages: duplicate image → “This image already exists.”; invalid image/metadata → “Invalid image or metadata.”; asset still referenced → “This asset is in use.”; provider failure → “Media library unavailable.”

Because the backend collapses Django validation into a generic 400, a validation failure rarely tells you **which** field is wrong. Use the field limits in this guide, or call the backend endpoint directly in a development environment to see the detailed serializer errors.

## Unsaved-change guards

- Profile detail: dirty check compares the initial profile fields with the current form. Reloading and the browser’s unload guard ask for confirmation.
- Site settings: its own dirty check; saving is blocked while the profile form is dirty.
- Identity: selecting another section, reordering, or leaving asks to discard.
- Career: switching tabs or selecting another entry asks to discard.
- Portfolio: selecting another project asks to discard.
- Media dialog: no unsaved-change guard, but upload progress disables the upload button and the close button remains available.
