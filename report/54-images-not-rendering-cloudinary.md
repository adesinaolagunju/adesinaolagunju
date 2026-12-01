# 54 — Profile and gallery images not rendering

**Gate: FIXED locally; one Vercel environment value remains an owner action.**

This report records why the profile portrait and gallery photographs were missing, the local fix, and the single production setting required. No secret value appears in this report; the Cloudinary cloud name is a public delivery identifier, not a credential.

## Symptom

The profile portrait and the gallery photographs were absent on `http://localhost:3000` and on `https://adesinaolagunju.vercel.app`. The pages rendered their text but no `<img>` elements at all.

## Investigation

1. The Cloudinary files themselves are healthy. Direct requests returned `200`:

   | URL | Result |
   | --- | --- |
   | portrait PNG | `200 image/png`, 2,011,237 bytes |
   | gallery JPG | `200 image/jpeg`, 75,865 bytes |

2. The public API returned the correct Cloudinary URLs in `/api/v1/public/homepage` and `/api/v1/public/gallery`.

3. `frontend/lib/career.ts` deliberately rejects any media URL whose Cloudinary cloud is not configured:

   ```ts
   const cloud = process.env.CLOUDINARY_CLOUD_NAME ?? process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME ?? "";
   if (!cloud) return null;
   ```

   With no cloud name, `safeMediaUrl()` returned `null`, so components rendered **nothing** instead of an image. That is why the HTML had zero `<img>` tags rather than broken images.

4. `frontend/next.config.ts` only registers the Cloudinary host for `next/image` when the same value is present:

   ```ts
   const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
   images: { remotePatterns: cloudName ? [{ hostname: "res.cloudinary.com", pathname: `/${cloudName}/image/upload/**` }] : [] }
   ```

   Confirming the cause, the Next image optimizer returned `400` for a real Cloudinary URL:

   - local `/_next/image?...` → `400`
   - deployed `https://adesinaolagunju.vercel.app/_next/image?...` → `400`

5. The deployed homepage also had `0` `<img>` elements, so the value is missing on Vercel as well, not only locally.

## Fix

`CLOUDINARY_CLOUD_NAME` was set to the public cloud identifier in the local frontend environment:

```
CLOUDINARY_CLOUD_NAME=pwjedv9f
```

`next.config.ts` then injects `NEXT_PUBLIC_MEDIA_CLOUD_NAME` from it at build time and registers the remote pattern, so both `safeMediaUrl()` and `next/image` accept the URLs.

Because this value is read by `next.config.ts` and inlined into the browser bundle, **Vercel requires a redeploy after it is added**.

## Owner action (Vercel)

In Vercel → Project → Settings → Environment Variables → Production, add:

```
CLOUDINARY_CLOUD_NAME=pwjedv9f
```

Then **Redeploy**. `NEXT_PUBLIC_MEDIA_CLOUD_NAME` does not need to be set separately; `next.config.ts` derives it. No Cloudinary API key or secret belongs in the frontend.

## Verified locally

| Check | Result |
| --- | --- |
| Homepage `<img>` count | `1` (portrait) |
| Gallery `<img>` count | `2` (thumbnail + lightbox) |
| Profile `<img>` count | `1` (portrait) |
| Next image optimizer for the portrait | `200` |
| Portrait `alt` | “Adesina Olagunju” |

The deployed optimizer still returns `400` until the Vercel value above is set and the project is redeployed.

## Files changed

- `frontend/.env.example` already documented `CLOUDINARY_CLOUD_NAME`; no code change was required.
- Ignored local configuration: `frontend/.env.local` gained `CLOUDINARY_CLOUD_NAME=pwjedv9f`.
- `report/51-app-system-guide/10-troubleshooting-for-beginners.md` gained a plain-English entry.
- `docs/deployment-staging.md` and `docs/production-launch.md` note that the value is required for images.
- `report/54-images-not-rendering-cloudinary.md` (this report)

## Not done

- No Vercel environment variable was set or redeployed; no Vercel credential is available in this workspace.
- No Cloudinary credentials were read, printed or changed.
