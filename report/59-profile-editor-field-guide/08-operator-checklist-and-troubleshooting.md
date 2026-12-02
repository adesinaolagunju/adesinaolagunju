# 08 — Operator checklist and troubleshooting

This is the practical companion to the reference chapters. Use it in order when filling in a profile for the first time, and use the troubleshooting tables when something does not appear where you expect.

## 1. Before you start

- Sign in at `/admin` with an active superuser account. There is no public signup and no password reset.
- Confirm you are editing the intended profile. The URL is `/admin/profiles/<id>`; the slug shown in the form is what the public site requests.
- Know the public slug the deployment expects. The frontend resolves the public profile from `SITE_PROFILE_SLUG`. If that environment variable does not match the profile's current slug, the public site cannot find the profile no matter how it is published.
- Have your media ready: JPEG, PNG or WebP, each no larger than 8 MiB. Alt text is required.
- Do not paste secrets, identity documents or client-confidential material into public fields or public media. Everything marked public is world-readable.

## 2. Fill-in order

The order below avoids the most common dead end: publishing children while the parent profile or site settings are still hidden, so nothing appears and it is unclear why.

1. **Profile** — name, slug, headline, biography. Save as `draft`.
2. **Portrait** — optional. Upload or select a ready public image. This is a separate request from the profile save.
3. **Site settings** — create/update the one-to-one settings record, set the two display flags, save as `draft`.
4. **Media** — upload any images the career and portfolio entries will use. Use private visibility for anything not yet cleared.
5. **Identity** — chapters, acknowledgements, values, mission, vision, philosophy, milestones. Save each entry as `draft`.
6. **Career** — organizations, education, experience, skill groups, skills, credentials. Save as `draft`.
7. **Portfolio** — technologies first, then projects with their nested sections, metrics, links and gallery. Save as `draft`.
8. **Review** — open `/admin/preview/<id>`, then inspect each editor's list.
9. **Publish** — set `status=published`, check `approved`, set `publish_at` (use **Publish now** or a past time) on every record you want public, **children before or together with parents**, finishing with site settings and the profile.
10. **Verify** — open the public pages in a private window and check the navigation, `/about`, `/profile`, `/experience`, `/education`, `/skills`, `/certifications`, `/portfolio`, `/resume`, the sitemaps and the feeds.

Publishing the profile last is deliberate: the moment the profile and settings are public, every already-published child becomes visible at once, which makes the final verification meaningful.

## 3. Screen-by-screen checklist

### 3.1 Profile list (`/admin/profiles`)

- [ ] Search and status filter return the expected profiles.
- [ ] The row you intend to edit shows the expected slug and revision.
- [ ] **New profile** creates a draft with only display name and slug; everything else is filled on the detail page.

### 3.2 Profile detail (`/admin/profiles/<id>`)

- [ ] **Display name** — required, max 150.
- [ ] **Slug** — required, max 120, `[a-zA-Z0-9_-]+`; this is the public lookup key.
- [ ] **Headline** — optional, max 250.
- [ ] **Biography** — optional, multiline. This is also what makes the site add an “About” navigation entry.
- [ ] **Status** — leave `draft` until launch.
- [ ] **Approved for publication** — leave off until launch.
- [ ] **Publish at (your local time)** — blank is allowed while drafting; required before publishing.
- [ ] Save. The page shows “Profile saved.” and the revision increases.
- [ ] **Editorial portrait** — only after the profile form is clean, because the page refuses to change the portrait while profile edits are unsaved.
- [ ] **Public site settings** — only after the profile form is clean, for the same reason.

### 3.3 Site settings panel (on the profile detail page)

- [ ] Record exists; if it says the settings do not exist yet, save once to create them (`expected_revision` is null on create).
- [ ] **Status** — `draft` until launch.
- [ ] **Approved for publication** — off until launch.
- [ ] **Publish at (your local time)** — required before publishing.
- [ ] **Show public social links** — on only if the social links are themselves public; this flag gates them.
- [ ] **Publish résumé and PDF** — on only if you want the résumé link and PDF; it also needs at least one public career item.
- [ ] Save. Publishing settings is what makes identity, career and portfolio endpoints return data at all.

### 3.4 Identity (`/admin/profiles/<id>/identity`)

- [ ] Pick the correct **kind** for each entry. Dates are only allowed on `milestone`; the backend rejects dates on other kinds.
- [ ] **Slug** — required, unique per `(profile, kind)`, max 120.
- [ ] **Title** — required, max 200.
- [ ] **Body** — required for a meaningful entry.
- [ ] **Private** — leave off for anything you want public; private sections never appear.
- [ ] **Source note** — internal only, never public.
- [ ] **Position** — used by the chapter reorder action.
- [ ] Save each entry; archive instead of deleting.
- [ ] Use **Reorder chapters** only with the complete chapter list; a partial list returns `409`.

### 3.5 Career (`/admin/profiles/<id>/career`)

For every tab:

- [ ] The entry belongs to the profile you are editing. Cross-profile organization/skill links are rejected.
- [ ] Slug is unique within the profile.
- [ ] Status, approval and publish time are all set for anything intended to be public.
- [ ] Archive, do not look for a permanent delete; there is none in Studio.

Per tab:

- [ ] **Organizations** — name, slug; website optional but must be HTTP(S).
- [ ] **Education** — degree, slug, start precision/year; end optional; no end while “Currently studying”.
- [ ] **Experience** — role, slug, start precision/year; end optional; no end while “Current role”; check the overlap warning; use confidentiality deliberately (redaction, not hiding).
- [ ] **Skill groups** — name, slug, position.
- [ ] **Skills** — group is required even though the UI does not mark it; create the group first.
- [ ] **Certifications** — title, slug, issued precision/year; expiry optional and not before issue; certificate media must be a ready image; “Verified” without a URL still saves but produces no public link.
- [ ] **Import** — run **Validate without creating** first, then **Import private drafts**. Imported credentials are always drafts and are never published automatically.

### 3.6 Portfolio (`/admin/profiles/<id>/portfolio`)

- [ ] **Technologies** first, so they are available in the project selector.
- [ ] **Title**, **Slug**, **Category**, **Classification**, **Role** — required.
- [ ] **Start precision + Start year** — use **Year only**. The form has no month/day inputs; choosing a finer precision without month/day fails validation.
- [ ] **Ongoing** — on means no end date.
- [ ] **Private note** — internal only; never public.
- [ ] **Cover** — a ready image; must be public if the project is public at save time.
- [ ] **Rich sections** — every row needs slug, title and body. Remove empty rows before saving. Remember new sections get no publish time from the UI.
- [ ] **Metrics** — approved claims need an evidence note; duplicate labels fail.
- [ ] **Links** — HTTP(S) only, no embedded credentials; tick **Public link** for anything that should appear.
- [ ] **Gallery** — ready images; mark genuinely sensitive screenshots confidential; removing a row is permanent.
- [ ] Save, then re-check the preview.
- [ ] **Archive** a project instead of deleting it; archived projects remain editable.

### 3.7 Media dialog

- [ ] File is JPEG/PNG/WebP and ≤ 8 MiB, single frame, within the pixel limits.
- [ ] **Alt text** is present, meaningful and ≤ 250 characters.
- [ ] **Visibility** is `private` unless the file is cleared for the public web.
- [ ] Focal point keeps the subject in frame.
- [ ] After upload, confirm the card shows `ready`.
- [ ] Delete only unreferenced assets; remove references in the owning content first.

## 4. Launch checks

### 4.1 In Studio

- [ ] Profile: `published`, approved, publish time due.
- [ ] Site settings: `published`, approved, publish time due, correct display flags.
- [ ] Every child record you expect to see: `published`, approved, publish time due.
- [ ] No `is_private` on identity sections you expect to see.
- [ ] No `is_confidential` on projects or gallery images you expect to see.
- [ ] Technologies used by public projects are themselves published, approved and due.
- [ ] Media referenced by public content is public and `ready`.
- [ ] Social links are published if **Show public social links** is on.
- [ ] At least one other public section exists if you want the Résumé link to appear in the menu; the résumé endpoint itself only requires `show_resume`.

### 4.2 In a private browser window

- [ ] `/` loads with the homepage.
- [ ] The menu contains the sections you expect.
- [ ] `/about` and `/profile` show the biography, not “This information is not available right now.”
- [ ] `/experience`, `/education`, `/skills`, `/certifications` show approved content or a clear empty state.
- [ ] `/portfolio` lists public projects; `/portfolio/<slug>` opens one.
- [ ] `/resume` works and the PDF downloads if enabled.
- [ ] `/gallery`, `/articles`, `/contact`, `/newsletter` behave as configured.
- [ ] `/sitemaps/pages.xml`, `/sitemaps/profiles.xml` and the feeds return content rather than a `503`.
- [ ] Images render. A broken image usually means the media is private, not `ready`, or the Cloudinary cloud name is missing/mismatched.

### 4.3 API spot checks

Run these from a terminal (replace the host if you are checking staging):

```bash
curl -i https://<frontend-host>/
curl -i https://<backend-host>/api/v1/health/live
curl -i https://<backend-host>/api/v1/health/ready
curl -i https://<backend-host>/api/v1/public/site-settings/<slug>
curl -i https://<backend-host>/api/v1/public/profiles/<slug>
curl -i https://<backend-host>/api/v1/public/identity/<slug>
curl -i https://<backend-host>/api/v1/public/career/<slug>
curl -i https://<backend-host>/api/v1/public/portfolio
```

Expected: `200` for health and for the public resources once the profile is public. `404` on the public resources means the profile or the site settings are not public, or the slug is wrong. `503` on “Discovery unavailable” is the frontend's sitemap message when it cannot resolve the public site (usually a missing or mismatched `SITE_PROFILE_SLUG`).

## 5. Troubleshooting

### 5.1 “Published but nothing shows” decision tree

Work top to bottom and stop at the first failure.

1. **Is the profile itself public?**
   `GET /api/v1/public/profiles/<slug>` must return `200`.
   If `404`: check profile status, approval, publish time, and the slug.
2. **Are site settings public?**
   `GET /api/v1/public/site-settings/<slug>` must return `200`.
   If `404`: open the profile detail page, fix **Public site settings**, save. This is the single most common cause.
3. **Does the frontend know the slug?**
   If the deployment sets `SITE_PROFILE_SLUG`, it must equal the public slug. A mismatch breaks the menu, About/Profile, sitemaps and feeds while the API still works.
4. **Is the specific record public?**
   Check its own status, approval and publish time. Remember a blank publish time is hidden even when status is `published` and approval is checked.
5. **Is the record’s parent or dependency public?**
   Identity needs the profile and settings. Career and portfolio need the profile and settings. A project needs its technologies to be public before they render. Social links need settings plus `show_social_links`.
6. **Is it excluded by a flag?**
   Identity: `is_private`. Project: `is_confidential` (excluded entirely). Gallery image: `is_confidential`. Metric: `claim_approved`. Link: `is_public`. Experience: `is_confidential` (redacted, still visible).
7. **Is the media usable?**
   Public content requires a public, `ready`, image asset with a valid Cloudinary identity. A private asset silently produces no image.
8. **Is the navigation entry missing?**
   A career page only renders when its key is in `navigation`. That requires at least one public record of that type. A résumé also needs **Publish résumé and PDF**.
9. **Is it a caching or timeout issue?**
   Public reads use `no-store`, but a CDN or the BFF can still hold a stale response briefly. Retry once; if the API is correct and the page is not, check the deployment.

### 5.2 Common symptoms

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| “This information is not available right now.” on `/about` or `/profile` | Profile or site settings not public; wrong slug; frontend cannot reach the backend. | Fix both publication gates; confirm the slug and the public backend URL. |
| “This section is not available right now.” | The section key is not in the public navigation, usually because nothing of that type is public. | Publish at least one record of that type. |
| “No approved … have been published yet.” | The page is reachable, but no child record passes its own gate. | Check status, approval, publish time on the children. |
| Menu lacks About / Gallery / Contact | `SITE_PROFILE_SLUG` missing or wrong, so site identity cannot resolve. | Set the environment variable to the public slug and redeploy. |
| Sitemap returns `503 “Discovery unavailable”` | Same root cause as above, or the discovery endpoint cannot resolve the profile. | Fix the slug configuration and verify `/api/v1/public/discovery/<slug>`. |
| Images are broken or blank | Media is private, not `ready`, or `CLOUDINARY_CLOUD_NAME` / `NEXT_PUBLIC_MEDIA_CLOUD_NAME` is missing or wrong. | Publish/re-upload the asset; configure the cloud name on frontend and backend; redeploy. |
| Upload fails with “Media library unavailable.” | Cloudinary credentials missing or rejected. | Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` on the backend. |
| Upload fails with “Invalid image or metadata.” | Corrupt file, unsupported format, multi-frame, too large after normalization, blank/over-long alt, over-long caption/credit, focal out of range. | Re-export the image, shorten the text, keep the focal point 0–100. |
| “This image already exists.” | Same bytes uploaded with the same visibility before. | Find and reuse the existing asset, or change the image. |
| “This asset is in use.” | The asset is still referenced by content. | Remove the portrait/attachment/cover/gallery row and save the owner first. |
| “This content changed or the slug is unavailable.” | `409`: stale revision or duplicate slug. | Reload the editor and reapply the change; pick a different slug. |
| “Please check the submitted fields.” | The backend rejected a field, usually collapsed from a detailed serializer error. | Check required fields, max lengths, date precision components, nested rows, duplicate labels/slugs. |
| “Studio unavailable.” | BFF timeout or backend 5xx. | Retry; if persistent, check backend health and the `STUDIO_UPSTREAM_TIMEOUT_MS` setting. |
| “Sign in required.” | Session expired and the automatic refresh failed. | Sign in again; unsaved edits may be lost. |
| “Save or discard profile edits before changing the portrait/site settings.” | The profile form is dirty. | Save or discard the profile form first. |
| “A published, approved profile needs a publish time…” | Client-side block. | Use **Publish now** or set a date/time; or uncheck approval. |
| Skill will not save | No group selected. | Create/select a skill group; Group is required in the UI. |
| Portfolio project will not save | A nested row is invalid: duplicate metric label, approved claim without evidence, private asset on a public project, bad URL, or invalid date components. Completely empty rows are auto-dropped on save. | Fix or remove the offending non-empty row; check date precision/month/day fields. |
| Can’t enter month/day for project date | Precision is year/undated. | Set Start/End precision to Year and month or Full date; month/day inputs appear. |
| Need to retire a portfolio technology | Technology should no longer be public/used. | Use the **Archive** button on the technology row (confirmation + revision check). |
| Identity section published but not visible | Section is still private, or profile/site settings gate fails. | Uncheck “Keep this section private”; confirm profile and site settings are public. The editor shows a warning for published-but-private sections. |
| Need to restore an archived identity section | Section was archived. | Click **Restore** on the archived section row; it becomes draft, then edit/publish as needed. |
| Media details wrong after upload | Alt/caption/credit/focal point needs change. | Use **Edit details** in the media dialog; save uses revision conflict checks. Visibility cannot be changed through metadata edit. |
| Can’t find an older media asset | Media list is paginated. | Use search/visibility filter and click **Load more**. |
| New portfolio section never appears publicly | The UI does not send a section publish time, so the section is not due. | Set the section's `publish_at` through the API, or reuse an existing section that already has one. |
| Résumé link missing | `show_resume` off, or nothing public that the menu counts (experience, education, a group with public skills, credentials or writing). | Enable the flag and publish at least one such item. The `/resume` endpoint itself only needs the flag. |
| Experience shows “Confidential experience” with no details | `is_confidential` is on. | Turn it off if the details are cleared; otherwise this is intended. |
| Overlap warning on experiences | Two stated date ranges overlap. | Confirm it is intentional; the warning does not block saving. |
| Dates look one day off | Calendar dates are not timestamps; they are rendered as stated. Only `publish_at` uses timezones. | Set the publish time in local time; leave calendar dates alone. |
| Public page shows a stale version after saving | CDN/BFF cache, or the browser tab. | Hard-refresh; confirm the API payload; redeploy if a build-level cache is involved. |

### 5.3 Save-failure triage

When a save fails and the message is generic:

1. Note the exact screen and the last field you changed.
2. Check the obvious constraints: required fields, maximum lengths, slug pattern, URL scheme.
3. For dates, confirm precision and components agree. Never leave a month/day value with a coarser precision.
4. For nested portfolio rows, remove the most recently added row and retry. If the save succeeds, the row was the problem.
5. For `409`, reload rather than retrying the same payload; the revision is stale.
6. For `503`, retry once after a short wait. If it repeats, check backend health and Cloudinary configuration.
7. In a development environment, call the backend endpoint directly to see the detailed serializer error; the browser deliberately receives a short message.

### 5.4 “I edited it and the revision keeps changing”

- Every Studio save, archive, portrait change and chapter reorder increments `revision`.
- Opening two tabs and saving in both will produce a `409` in the older tab. Reload it and reapply.
- An unrelated save can bump the revision even when content looks unchanged. This is expected and is not data loss.

### 5.5 “I need to remove something permanently”

Studio deliberately has no permanent content delete:

- Profiles, settings, identity, career entries, projects and technologies are **archived**, not deleted.
- Project sections removed from the form are archived on save.
- Project metrics, links and gallery rows removed from the form are hard-deleted on save.
- Media is hard-deleted only when unreferenced.

If you truly need a hard delete, do it through a controlled backend process, not by editing the database casually. Archiving is the safe default and is reversible by changing the status back.

## 6. Environment and deployment checklist (owner actions)

These are configuration items, not field behaviour. They are repeated here because they are the usual reason a correctly filled profile still looks empty.

| Setting | Where | Value / purpose |
| --- | --- | --- |
| `SITE_PROFILE_SLUG` | Frontend production environment | Must equal the public profile slug. Missing/wrong breaks the menu, About/Profile, sitemaps and feeds. |
| `BACKEND_URL` | Frontend | Studio and preview upstream. Must be reachable from the frontend runtime. |
| `PUBLIC_BACKEND_URL` | Frontend | Public reads and the media proxy. Must be reachable. |
| `INTERNAL_AUTH_SECRET` | Frontend + backend | Must match, or every Studio write fails. |
| `STUDIO_UPSTREAM_TIMEOUT_MS` | Frontend | Defaults to 30 s; keep it generous enough for slow saves. |
| `PUBLIC_UPSTREAM_TIMEOUT_MS` | Frontend | Public read timeout. |
| `CLOUDINARY_CLOUD_NAME` | Backend | Required for uploads, deletes and public URLs. |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Backend | Required for uploads and deletes. Never expose them to the frontend. |
| `CLOUDINARY_CLOUD_NAME` (frontend build) | Frontend | Exposed by `next.config.ts` as `NEXT_PUBLIC_MEDIA_CLOUD_NAME` for in-browser media previews and `next/image` remote patterns. |

After changing any of these, redeploy. Environment changes do not apply to an already-running deployment.

## 7. Routine maintenance

- Check `/api/v1/health/ready` and `/api/v1/health/live` regularly. The liveness endpoint performs a light database query so a low-traffic free-tier database does not pause from inactivity.
- Review archived records occasionally and either restore or leave them archived; they still appear in Studio lists.
- Remove unused media by first removing its references; otherwise the delete button stays disabled.
- Before changing the profile slug, remember that `SITE_PROFILE_SLUG` and any external links must be updated too.
- Keep private notes (`source_note`, `confidential_note`, `private_note`) free of secrets; they are not public, but they are readable by anyone with Studio access.
