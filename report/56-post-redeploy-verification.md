# 56 — Post-redeploy verification

**Status: IMPLEMENTED — VERIFICATION PENDING (owner actions).**

This report records what changed on the deployed site after the profile/save and image work, what is now confirmed, and the two owner actions that remain.

## What changed outside this workspace

Commit `b535398` (“Saving issue solved”) is on `origin/main`. It contains the Studio timeout change from `report/55-studio-save-timeout-diagnosis.md` plus the documentation updates. The Vercel project was redeployed after that, because the deployed frontend now renders images that the previous build rejected.

No commit, push or deployment was performed from this workspace. This report is uncommitted.

## Verified against the live site (2026-12-01)

| Check | Result |
| --- | --- |
| `GET /` | `200`, shows Adesina, “Software Engineer”, biography |
| `GET /gallery` | `200`, 2 photographs |
| `GET /about` | `200` |
| `GET /profile` | `200` |
| `GET /admin/profiles/1` | `200` (sign-in page) |
| `GET /api/studio/profiles/1` with no session | `401 {"error":"Sign in required."}` — expected |
| Homepage `/_next/image` for the portrait (`png`) | `200 image/png` |
| Gallery `/_next/image` for the photograph (`jpg`) | `200 image/jpeg` |

The image regression is fixed in production: the previous build had **0** homepage images and the optimizer returned `400`. `CLOUDINARY_CLOUD_NAME` is now present in the Vercel build.

## Confirmed remaining gap: `SITE_PROFILE_SLUG` is missing in Vercel

The homepage and gallery work because they read slug-free endpoints (`/api/v1/public/homepage`). Every page that starts from the site record fails:

- The header menu only shows Home/Search/Theme; About, Gallery and Contact are absent.
- `/about` and `/profile` render “This information is not available right now.”
- `/sitemaps/pages.xml` returns `503 “Discovery unavailable”`.

`lib/discovery.ts` returns `null` **before any network call** when `SITE_PROFILE_SLUG` is unset or invalid, so the `503` is direct proof that the variable is missing (not a slow backend). The backend endpoints themselves are healthy:

- `/api/v1/public/site-settings/ade123` → `200`, `display_name: Adesina`, `navigation: [about, gallery, contact]`
- `/api/v1/public/profiles/ade123` → `200`
- `/api/v1/public/identity/ade123` (used by About/Profile) is the same family of endpoint.

## Still unverified

The deployed build should now carry the 30-second Studio timeout. It cannot be exercised without an authenticated session, so the real save test is an owner action.

## Owner actions

1. In Vercel → Project → Settings → Environment Variables → Production, set:
   - `SITE_PROFILE_SLUG=ade123`
   - Confirm `CLOUDINARY_CLOUD_NAME` and, if the browser also loads media directly, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`.
   - Optional: `STUDIO_UPSTREAM_TIMEOUT_MS=60000` if saves still take longer than the 30-second default.
2. Redeploy. Check that the menu now shows About/Gallery/Contact and `/about`, `/profile`, `/sitemaps/pages.xml` render.
3. Open `https://adesinaolagunju.vercel.app/admin/profiles/1`, edit a field, press **Save changes**.
   - “Profile saved.” and the unsaved label clearing means the timeout fix is confirmed.
   - A conflict message means another save happened first; reload and re-apply.
   - “Please check the submitted fields” means Django rejected the values, not a timeout.
   - “Studio unavailable” after 30 seconds means the proxy budget is still too small; raise `STUDIO_UPSTREAM_TIMEOUT_MS`.

If the save still fails, capture the browser Network entry for `PATCH /api/studio/profiles/1`: status, response body and duration. That identifies whether the request timed out, was rejected, or never left the browser.

## Warnings

- Profile revision `5` (bumped 4 → 5 by the earlier no-op diagnostic save) is unchanged; no content field was edited.
- No production content was modified during this verification; all checks were reads.
- Do not weaken CSRF, origin, authentication, validation or revision checks to make saving appear to work.
