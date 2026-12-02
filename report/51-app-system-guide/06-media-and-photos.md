# Photos, images, and the media library

## What the media library is

The media library is a shared cupboard of images used across the site: portraits, article covers, project screenshots, gallery photos, certificate images, and more. Upload once, reuse where needed.

The browser never uploads directly to the image provider. The backend signs the upload and the frontend shows progress. Provider credentials stay on the server.

## Uploading an image

1. Open the media library from the Studio (available on the verified admin dashboard and in image pickers).
2. Choose an image file.
3. Wait for the upload to finish. Progress measures the transfer to the site server, not the provider’s later processing.
4. Fill in the alt text and choose visibility.
5. If needed, set the focal point used for cropping previews.
6. After upload, use **Edit details** to update alt/caption/credit/focal point. Edits use revision checks to avoid overwriting newer changes.

Accepted files:

- single-frame JPEG, PNG, or WebP only;
- maximum 8 MiB after processing;
- maximum 10,000 pixels per side and 20 million pixels total;
- SVG, animated images, and non-image files are rejected.

Uploaded filenames are ignored. Images are decoded and re-encoded to remove hidden metadata such as EXIF.

## Public vs private images

- **Private** is the default. Private images are not given a public URL.
- **Public** images become accessible by URL immediately. This happens independently of whether any content uses them.

This is the most important safety rule: **a public image URL can be opened even if the page using it is later unpublished.** Never upload confidential documents, identity papers, private family photos, or client material as public images.

Private library entries currently show metadata only, not a remote preview.

## Alt text, captions, and credits

- **Alt text** describes the image for screen readers and when the image fails to load. Write what matters, not “image”.
- **Caption** is visible editorial context.
- **Credit** records the photographer/source.
- **Consent** is required for public gallery entries.
- **Focal point** helps show the important part of a photo in different shapes.

## Browsing, editing, reusing and deleting

- The library supports search and visibility filters, shows newest first, and loads 20 items per page with **Load more**.
- Each card shows visibility/upload status, reference count, and actions. **Edit details** updates alt/caption/credit/focal point; visibility is not changed by metadata edit.
- Private->public visibility remains a separate explicit, confirmed action with a warning that the file becomes world-readable.
- Content references images through usage records. A referenced image is protected from deletion.
- Deleting an image is a deliberate action; provider errors are reported generically and the record is kept if deletion fails.
- Failed or pending uploads remain visible so they can be inspected or retried.
- A maintenance command can list unreferenced old records. It defaults to a dry run. Destructive cleanup requires explicit confirmation and an active superuser actor.

## What is verified and what is not

- Image type, size, dimension, and metadata stripping are enforced in code.
- Actual provider behaviour (authenticated delivery, CDN invalidation, account limits) has not been verified with a live account. Confirm it before relying on it.
- Public image URLs are served by the image provider; the site’s publication rules do not protect them.

## Practical checklist

- [ ] Is this image safe to be public forever?
- [ ] Does it have useful alt text?
- [ ] Is the credit/consent recorded?
- [ ] Is the focal point set for portraits and covers?
- [ ] Is it actually the right image, not a placeholder or screenshot with private data?
