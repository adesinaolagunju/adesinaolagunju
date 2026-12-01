# When something looks wrong

Use this table to identify what is usually happening. It avoids technical jargon where possible.

## Public website

| What you see | What it usually means | What to do |
| --- | --- | --- |
| “Published information is not available right now” | The server could not get public content, or none is published/due yet. | Check that the profile and settings are public, that the content is approved/published/due, and that the backend is running. |
| Homepage is empty but the Studio has content | The content is not public yet, or the profile/settings are not public/due. | Publish and approve the profile and settings, then the content. A published, approved profile with an **empty Publish at** is still hidden; open the profile and site settings and set Publish at to now (or click **Publish now**). |
| Profile and gallery both say “Published” but the site is still empty | “Published” alone is not enough: the publish time must also be set and due. | Set **Publish at** on the profile and on the site settings, and tick **Approved for publication** on the site settings. The gallery is hidden whenever its parent profile is hidden. |
| A page is missing from the menu | That section has no public content. | Publish at least one approved, due item in that section. |
| The menu only shows Home/Privacy/Sitemap and About/Profile say unavailable, but the homepage works | The frontend does not know which profile is the site owner, or its navigation has no sections. | On the frontend host set `SITE_PROFILE_SLUG` to the profile slug (for example `ade123`) and redeploy. Then publish/approve the sections you want in the menu. |
| Gallery photo is missing | It lacks consent, a public-ready image, approval, or a due publish time. | Review the entry’s consent and media state. |
| No images appear anywhere (portrait, gallery, covers) but the text is fine | The frontend does not know the Cloudinary cloud name, so it deliberately drops every image URL. | Set `CLOUDINARY_CLOUD_NAME` on the frontend host (and in local `.env.local`), then redeploy/restart. The cloud name is public, not a secret. |
| Portfolio project is missing | It is confidential, a draft, archived, or not due. | Check confidentiality and publication state. |
| Article is not in the sitemap | It is draft/archived/future-dated, marked `noindex`, or has an external canonical URL. | Review article SEO settings. |
| Search finds nothing | Nothing public matches, or the content is a draft. | Verify publication state and spelling. |
| Contact form fails | The backend is unreachable, validation failed, or consent is missing. | Try later; check the fields; check backend status. |
| Newsletter form is unavailable | Newsletter activation is incomplete. | Complete the owner activation checklist. |

## Admin login

| What you see | What it usually means | What to do |
| --- | --- | --- |
| 503 “Service unavailable” and no backend log | The front office could not reach the backend: wrong backend address, missing/mismatched internal secret, or the backend is down. | Confirm `BACKEND_URL`, confirm both sides share `INTERNAL_AUTH_SECRET`, ensure Django is running, restart the frontend. |
| 401 “Unable to authenticate” | Wrong username/password, or the account is not an active superuser. | Verify credentials and superuser status on the correct database. |
| First sign-in says the service is unavailable, but the next attempt works | The first request hit a cold database or a slow backend and took longer than the sign-in wait. Django may have created a session, but the browser never received the cookies. | Wait a few seconds and sign in once more. If every attempt is slow, check database connectivity and the backend log. |
| Two-factor prompt | Two-factor is enabled. | Enter the current code or a recovery code. |
| Immediate sign-out or repeated login | Session refresh problem or multi-tab refresh conflict. | Sign in again; avoid simultaneous refreshes in many tabs. |
| “Forbidden” / request rejected | The request origin or CSRF token did not match. | Open the site at the exact configured address; don’t mix `localhost` and `127.0.0.1`. |

## Backend and database

| What you see | What it usually means | What to do |
| --- | --- | --- |
| `failed to resolve host ...` | The machine cannot resolve the database hostname: network, DNS, VPN, or wrong address. | Check connectivity and the approved database address. |
| `DATABASE_URL` required in production | The backend is running with debug off and no database configured. | Supply the approved database setting privately. |
| “no such table” | Migrations have not been applied to that database. | Run the migration plan and apply migrations on the approved target. |
| Repeated `GET /health` 404 | Something outside the app is probing `/health`. | Use `/api/v1/health/live` and `/api/v1/health/ready`, or point the probe there. |
| “Not Found” for a real API path | The running server is old, uses different URL configuration, or the view intentionally returned 404 for missing/private data. | Restart the correct code; check publication state; read the response body. |
| `500` error | An unexpected server problem. | Check the backend log; do not paste secrets or request bodies into reports. |

## Editing and saving

| What you see | What it usually means | What to do |
| --- | --- | --- |
| “Conflict” / 409 | Someone saved a newer version first. | Choose “use latest saved version” or deliberately overwrite. |
| Saving does nothing | Validation failed, the request was rejected, or the save is still waiting on a slow backend. | Read the error above the form; check required fields and dates. If it says the Studio is unavailable, wait and retry once. A very slow database can exceed the old 5-second save budget; the current default is 30 seconds and can be raised with `STUDIO_UPSTREAM_TIMEOUT_MS`. |
| “Unsaved changes” warning remains after Save | The save did not complete, so the form is still different from the stored version. | Read the error, retry, or reload and re-apply the edit. If it reports a conflict, another save happened first. |
| Image does not appear | The image is private, not ready, belongs to a different provider cloud, or the site’s image-cloud setting is missing. | Use a public, ready image; configure the non-secret image cloud name. |
| Upload rejected | Wrong file type/size, animated image, or non-image file. | Use a single-frame JPEG, PNG, or WebP under the limits. |
| Publish button blocked | Required checklist items are missing. | Complete the checklist, approval, and publication fields. |
| Content published but not visible | A parent (profile/settings) is not public, or the publish time is still in the future. | Check parent publication and the scheduled time. |

## Next.js development

| What you see | What it usually means | What to do |
| --- | --- | --- |
| “uncached data during prerendering” | A page fetches live data without opting out or streaming. | Public pages use `export const instant = false` by design; add the same to any new live-data page. |
| 503 from a `/api/admin/*` route | The BFF could not authenticate to or reach the backend. | See the admin login section above. |
| Changes do not appear after editing environment files | Next.js only reads environment files on start. | Restart the dev server. |
| Works at `localhost` but not `127.0.0.1` (or vice versa) | The origin must match the configured public site address exactly. | Use one address consistently or update the setting. |

## Newsletter and email

| What you see | What it usually means | What to do |
| --- | --- | --- |
| “Sent” but no email in the inbox | The provider accepted the message; that is not inbox delivery. | Check the provider dashboard, spam folder, and domain authentication. |
| Delivery marked uncertain | The provider result was unclear (timeout, server error, interrupted worker). | Do not blindly retry; investigate. Only definitive rejections are retryable. |
| Unsubscribe does not work | The link may be expired or already used, or the request was a preview. | Use the current link; one-click unsubscribe requires a POST. |
| Test email goes nowhere | The recipient is not in the approved test list. | Add it to the approved test recipients list. |

## A good general rule

If the site looks broken, check these in order:

1. Is the backend running?
2. Can the frontend reach it at the configured address?
3. Is the data public, approved, and due?
4. Is the browser using the exact configured site address?

Most “broken” content states are actually publication-gate states, and most admin 503s are frontend/backend configuration mismatches.
