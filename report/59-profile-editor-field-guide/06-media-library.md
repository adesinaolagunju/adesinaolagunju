# 06 — Media library

## Where it appears

The media dialog is shared by every editor:

- Editorial portrait on the profile detail page.
- Attached media on education, experience and credentials.
- Cover image and gallery images on portfolio projects.
- The Studio sidebar (browse/upload only; no `onSelect` consumer).

The component is `frontend/components/admin/media-library.tsx`; the browser calls the same-origin BFF `/api/media`, which proxies to `/api/v1/admin/media`.

## Upload form

| UI label | Field | Required | Limit | Notes |
| --- | --- | --- | --- | --- |
| Image (JPEG, PNG or WebP; up to 8 MiB) | `file` | Yes | JPEG, PNG or WebP; ≤ 8 MiB; ≤ 10,000 px per side; ≤ 20 MP; one frame | The browser pre-checks 8 MiB; the backend re-checks after decoding and re-encoding. |
| Alt text | `alt` | Yes | 250 characters | Required and trimmed. Used as the public image alt text. |
| Caption | `caption` | No | 500 characters | Public caption where the consumer renders it. |
| Credit | `credit` | No | 250 characters | Public credit where the consumer renders it. |
| Visibility | `visibility` | Yes | `private` (default) or `public` | Public assets are immediately reachable by URL. |
| Focal point horizontal | `focal_x` | No | Range 0–100 in the UI → 0.0–1.0 in the API; default 50 → 0.5 | Used for `object-position` cropping. |
| Focal point vertical | `focal_y` | No | Same | Same. |

There is a live crop preview using the chosen focal point. Upload progress is shown as a percentage; the upload button is disabled while an upload is in progress.

### What the backend does to the image

- Reads at most 8 MiB + 1 byte and rejects empty/oversized files.
- Rejects unsupported formats, multi-frame images, images over 10,000 px on a side, and images over 20 million pixels.
- Applies EXIF orientation, converts to RGB/RGBA, and writes a fresh image so EXIF, ICC and other metadata are not forwarded.
- Re-encodes in the source format; if the normalized file exceeds 8 MiB, the upload is rejected.
- Computes a SHA-256 checksum used for duplicate detection.
- Uploads to Cloudinary with a generated `personal-brand/media/<32 hex>` public id.
- Public assets use Cloudinary delivery type `upload`; private assets use `authenticated`.

### Duplicate and retry behaviour

- There is a unique constraint on `(checksum, visibility)`. Uploading the same bytes with the same visibility returns `409` (“This image already exists.”).
- The same bytes may exist once as private and once as public, because visibility is part of the key.
- If a previous upload with the same checksum and visibility failed, the existing failed row is reused and retried instead of creating a duplicate.
- A failed Cloudinary upload marks the row `failed`; the browser can retry with the same file. Failed assets are never selectable and never public.

### After upload

- **Edit details** is available for uploaded assets: alt, caption, credit, focal_x, focal_y can be updated with revision conflict checks (`expected_revision`).
- **Visibility cannot be changed through metadata edit.** Private->public remains a separate explicit, confirmed action with clear warning that the file becomes world-readable. Public->private is not exposed as a silent metadata change either.
- Uploading does not publish anything by itself. It only creates a media asset; the content that references it still needs its own publication fields.
- Uploading a public asset **does** make the file immediately available at its Cloudinary URL. The UI warns about this. Do not upload confidential material as a public asset.

## Asset list

- Newest first.
- 20 assets per page with **Load more** when more are available.
- Search filters `alt` text/caption/credit with a case-insensitive substring match, capped at 100 characters.
- Visibility filter: all, public, private.
- Each card shows a preview (public ready assets only), alt text, `visibility · upload_status · N references`, and Select/Edit/Delete buttons.
- **Edit details** updates alt/caption/credit/focal_x/focal_y via `PATCH /api/media/{id}` with `expected_revision` (media revision). Visibility cannot be changed by this metadata edit endpoint; changing private->public remains a separate explicit, confirmed action with a clear warning that the file becomes world-readable.

### Selecting

- **Select** appears only when the dialog is opened with an `onSelect` consumer.
- Select is enabled only for `upload_status=ready`.
- Choosing an asset closes the dialog and hands the asset to the caller. What happens next depends on the caller:
  - Portrait: immediate request; needs no separate Save.
  - Career media: stored in the form; saved with the entry.
  - Project cover/gallery: stored in the form; saved with the project.

### Deleting

- **Delete** is disabled while `usage_count > 0`.
- Deletion confirms (“Delete this unreferenced asset? This also removes it from Cloudinary.”).
- The backend re-checks usages, deletes the Cloudinary file, then deletes the database row.
- If Cloudinary refuses or times out, the row is kept and the request fails with `503`.
- If the asset is in use, the API returns `409` (“This asset is in use.”).
- To delete a referenced asset, first remove every usage: remove the portrait, remove the career attachment, remove the project cover or remove the gallery row, save the owning content, then delete the asset.

## Visibility and public URLs

- `public_url(asset)` returns a URL only when all of these are true:
  - `visibility=public`
  - `upload_status=ready`
  - the configured Cloudinary cloud name is valid
  - `public_id` matches `personal-brand/media/<32 hex>`
  - the format is one of `jpg`, `png`, `webp`
- Otherwise the URL is `null`; the dialog shows “Private or image preview unavailable.”
- The dialog’s own preview check additionally requires HTTPS, host `res.cloudinary.com`, the exact configured cloud name, no credentials, no port, and a path under `/<cloud_name>/image/upload/`.
- Public consumers (portrait, career media, portfolio cover/gallery) also require the asset to be public and ready. A private asset attached to otherwise public content simply does not render; it does not break the page.

### Environment requirements

- Backend: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. If any is missing or the cloud name is malformed, uploads and deletes return `503` (“Media library unavailable.”).
- Frontend: `CLOUDINARY_CLOUD_NAME` at build time. `next.config.ts` validates it and exposes it as `NEXT_PUBLIC_MEDIA_CLOUD_NAME` for in-browser previews and `next/image` remote patterns. If it is missing or wrong, the library still lists assets but shows “Private or image preview unavailable” instead of thumbnails. No Cloudinary secret belongs in the frontend.
- The media BFF uses `PUBLIC_BACKEND_URL` (not `BACKEND_URL`) with a fixed 30-second timeout. This is separate from the Studio timeout.

## Limits and error reference

| Situation | Result |
| --- | --- |
| No file chosen | Client-side “Choose an image.” |
| File larger than 8 MiB in the browser | Client-side “Choose an image no larger than 8 MiB.” |
| Server rejects the file as oversized after normalization | `400` “Invalid image or metadata.” |
| Unsupported format / corrupt image / multi-frame | `400` “Invalid image or metadata.” |
| Blank or over-250 alt | `400` “Invalid image or metadata.” |
| Caption over 500 or credit over 250 | `400` “Invalid image or metadata.” |
| Focal point outside 0–1 | `400` “Invalid image or metadata.” |
| Duplicate bytes + visibility | `409` “This image already exists.” |
| Delete an asset with usages | `409` “This asset is in use.” |
| Cloudinary not configured / unreachable | `503` “Media library unavailable.” |
| Not signed in as an active superuser | `401` / `403` through the BFF. |

## Safe-use notes

- Treat every public upload as permanent and world-readable until it is unreferenced and deleted.
- Use private visibility for anything not yet cleared for publication.
- Use descriptive alt text; it is the only accessibility text the public pages have for the image.
- Do not upload identity documents, certificates with personal identifiers, client material or screenshots containing secrets.
- Keep originals outside the site if you may need to change metadata later, because the asset cannot be edited in place.

## Filled-in example (fictional)

| Field | Example |
| --- | --- |
| Image | `headshot-2026.jpg` (JPEG, 1.8 MiB, 2400×3000) |
| Alt text | `Portrait of Alex Example against a plain background` |
| Caption | `Studio portrait, 2026` |
| Credit | `Photo by Example Studio` |
| Visibility | `public` (after the owner has approved the portrait) |
| Focal point | 50 / 35 (keeps the face in frame in a wide crop) |
