# 55 — Studio profile Save appears to do nothing

**Status: IMPLEMENTED — VERIFICATION PENDING.**

This report records the investigation into the deployed Studio profile form failing to save, the bounded fix applied to the frontend BFF, and the verification that remains an owner action.

## Symptom

On `https://adesinaolagunju.vercel.app/admin/profiles/1`, editing profile fields and pressing **Save changes** did not persist the edit. Navigating away still showed the “You have unsaved changes” warning, and the public pages did not reflect the edit.

## What was checked

1. **Django write path** — a direct authenticated `PATCH /api/v1/admin/profiles/1` with an unchanged payload returned `200` and a new revision. The serializer, revision check, service layer and audit write are working.
2. **Deployed origin and CSRF gate** — a safe `POST /api/admin/logout` probe with no session returned `401 "Unable to authenticate."` rather than `403 "Request rejected."` This means the deployed Vercel origin and CSRF token were accepted; the failure was not a host/origin mismatch.
3. **Deployed BFF proxy path** — an authenticated stale-revision `PATCH /api/studio/profiles/1` returned `409` in **2.35 s**. Authentication, cookies, CSRF, the allowlist and the proxy target are working.
4. **Deployed Django latency** — the same stale-revision request directly against the deployed Django API returned `409` in **3.22 s**.
5. **Local BFF proxy path** — the same request through the local Next.js BFF returned `409` in **3.39 s**.

The deployed path is healthy, but a real save also performs the Django write plus public-cache invalidation. The BFF used a fixed **5-second** upstream timeout, so a legitimate save that crossed five seconds was aborted and reported as “Studio unavailable.” The form then stayed dirty, which is why the unsaved-changes warning remained.

## Fix

- `frontend/lib/studio-proxy.ts`
  - Added `STUDIO_UPSTREAM_TIMEOUT_MS`, bounded to **1000–120000 ms**.
  - Default raised from **5000 ms** to **30000 ms**.
  - The timeout still applies only to the Django fetch; CSRF, authentication, input validation, revision checks and authorization are unchanged.
- `frontend/app/api/studio/[resource]/[id]/route.ts`
  - The `POST` path previously hard-coded `5000` for every resource except contact-message retries. It now uses the configurable default. Contact-message retries keep their separate 15-second budget.
- `frontend/.env.example`
  - Documents `STUDIO_UPSTREAM_TIMEOUT_MS=30000`.
- Local ignored configuration `frontend/.env.local`
  - Sets `STUDIO_UPSTREAM_TIMEOUT_MS=60000` for the slow remote development database.
- Documentation
  - `docs/admin-auth.md` explains the separate Studio budget.
  - `docs/deployment-staging.md` lists the Vercel value.
  - `docs/production-launch.md` lists the value.
  - `report/51-app-system-guide/10-troubleshooting-for-beginners.md` explains the stale unsaved warning.

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npx eslint` on the changed proxy and route | passed |
| `npm run test:unit` | 17 tests passed |
| Local BFF stale-revision save | `409`, 3.39 s |
| Deployed BFF stale-revision save | `409`, 2.35 s |
| Deployed Django stale-revision save | `409`, 3.22 s |
| Deployed origin/CSRF gate | accepted; no-session logout returned `401`, not `403` |

## What is still required

The Vercel deployment still runs the previous build. The timeout change must be **committed and redeployed** before the deployed admin can use it. No Vercel credential or deployment command is available in this workspace, so no deployment was performed.

After redeploying:

1. Open the profile, edit a field, and press **Save changes**.
2. Confirm the toast says “Profile saved.” and the **Unsaved changes** label disappears.
3. If the page instead reports a conflict, reload and re-apply the edit; a newer revision exists.
4. If it reports “Please check the submitted fields”, the request reached Django and failed validation rather than timing out.

`STUDIO_UPSTREAM_TIMEOUT_MS` is optional because the code default is now 30 seconds. An owner can set it explicitly on Vercel if the deployed database is still slower than that.

## Warning: diagnostic revision bump

A no-op authenticated save was used to prove the Django write path. It changed only the profile revision and its audit entry (revision 4 → 5); no display name, headline, biography, publication state or publish time was changed. No further production content was edited during this investigation.

## Files changed

- `frontend/lib/studio-proxy.ts`
- `frontend/app/api/studio/[resource]/[id]/route.ts`
- `frontend/.env.example`
- `docs/admin-auth.md`
- `docs/deployment-staging.md`
- `docs/production-launch.md`
- `report/51-app-system-guide/10-troubleshooting-for-beginners.md`
- `report/55-studio-save-timeout-diagnosis.md` (this report)

Ignored local configuration (not committed): `frontend/.env.local` gained `STUDIO_UPSTREAM_TIMEOUT_MS=60000`.

## Not done

- No commit, push or Vercel deployment.
- No Vercel environment variable was added.
- No production content field was changed.
