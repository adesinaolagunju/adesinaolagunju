# Studio: direct image upload with names from the file

Local work on `main`. Not committed, pushed or deployed.

- Every image field (portrait, album cover, article and case-study covers and images, credential image, initiative image)
  now has **Upload image**: pick a file, it uploads as public and is selected at once. "Choose from library" remains.
  The article editor has **Upload image** next to Insert image; initiatives have **Upload attachment**.
- Alt text comes from the file name (`lib/image-upload.ts`): "lagos-tech-summit-2024.jpg" → "Lagos tech summit 2024".
  Camera/app names (IMG_…, DSC_…, WhatsApp Image …) are dropped; a direct upload of such a file gets "Photo".
  The gallery and media batch screens and the library's own upload form prefill alt text the same way; a camera
  name leaves it empty so it is still asked for.
- Uploading an image that is already in the library reuses it: the backend's 409 now includes the existing image
  (`backend/core/media_views.py`, `DuplicateMedia` carries the checksum), and the BFF passes it through.

Verification: backend 242 tests OK (throwaway PostgreSQL); `tsc` exit 0; eslint clean; unit 204 passed (new file-name
tests); Playwright 71 passed on the gallery, media, studio, insights, work, initiatives and experience specs, including
the new `direct-image-upload.spec.ts`. Real Cloudinary upload was not exercised (tests mock it).

## Editable image details in every image field

Once an image is chosen or uploaded, the field shows "Image details for search (optional)": Alt text and Caption,
prefilled (alt from the file name). Each box saves to the image itself when you leave it (Enter too), with a
"Saved to the image." note; an empty alt text is refused and the previous text kept. The edit is independent of the
form's own Save, so it is kept even if the popup is closed. The e2e fixture now applies media PATCHes (with the revision
check). Verification: tsc 0, eslint clean, unit 204 passed, Playwright 73 passed (one new test for this).

## "Choosing an image does not upload" (14 Dec)

Read-only checks on the owner's data: today's upload (asset 6) reached Cloudinary, is ready and public, is the
certificate of the published "Cybersecurity" credential, appears on `/experience`, and its image URL returns 200.
The likely cause was the library popup ("Choose from library"): choosing a file there only filled a form, which then
needed "Upload or retry". That popup now uploads on choose (same helper as Upload image) and, as a picker, selects the
image and closes. "team-photo.png" now gives "Team photo" ("photo"/"image" are dropped only in camera/app names).
Verified in a throwaway dev setup with Cloudinary simulated; unit 206 passed; tsc and eslint clean.

## Preview right after upload (14 Dec)

Credential image, initiative image and case-study extra images looked up the chosen image in a media list loaded when
the page opened, so a fresh upload had no preview until save. Those fields now add the new image to that list at once.
New e2e test (credential certificate preview before save); Playwright 50 passed on the related specs; tsc and eslint clean.
