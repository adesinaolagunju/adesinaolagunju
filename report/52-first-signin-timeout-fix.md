# 52 — First sign-in timeout fix

**Gate: COMPLETED for the isolated fix and regression evidence; real-backend confirmation is pending.**

This change is limited to the Next.js BFF authentication wait, the sign-in error message, an optional timeout setting, one documentation entry, and the isolated Playwright fixture/spec. No deploy, migration, production-data change, credential change, DNS/TLS change or live email was performed. No secret value appears in this report.

## Symptom

The first correct sign-in sometimes failed in the browser even though the Django log recorded a successful login. A second click on **Sign in** worked. The browser stayed on `/admin` and showed:

> Unable to sign in. Please check your details and try again.

The generic message made a slow server look like a wrong password.

## Root cause

`frontend/lib/admin-auth.ts` sent every BFF-to-Django authentication request with a hard-coded five-second abort:

```ts
signal: AbortSignal.timeout(5000)
```

A first login is the slowest authentication request: it opens the database connection, reads the account, hashes/checks the password, and writes a new `AdminSession` row. If that took more than five seconds, the BFF aborted the fetch. Django could still finish and create the session, but the Next.js route returned `503`, did not set the `admin_access` / `admin_refresh` cookies, and the client showed the generic failure. The second attempt re-used a warm connection and completed quickly.

This is consistent with the earlier local measurement where the first probe was much slower than the following probes.

## Fix

- `frontend/lib/admin-auth.ts`
  - Authentication writes (login, refresh, logout, revoke-all, security mutations) now wait up to **15 seconds** by default.
  - Read-only `GET /api/admin/me` and the security read wait up to **8 seconds**.
  - The write budget can be tuned with the server-only `AUTH_UPSTREAM_TIMEOUT_MS` value, clamped to 1,000–60,000 ms.
  - The wait is still bounded; a down backend cannot hang the route forever.
- `frontend/app/(admin)/admin/page.tsx`
  - A `429` now reports too many attempts.
  - A `503`/`504` now reports that the sign-in service is temporarily unavailable.
  - Other rejections keep the credential-focused message, so the wrong-password regression test remains valid.
- `frontend/.env.example` documents the optional `AUTH_UPSTREAM_TIMEOUT_MS` setting.
- `docs/admin-auth.md` records the timeout behavior and the cold-start failure mode.
- `report/51-app-system-guide/10-troubleshooting-for-beginners.md` gained a plain-English entry for “first attempt fails, second works”.

No automatic login retry was added. Retrying a timed-out login on the server could create a second Django session, and the browser never received the first one. The user retries deliberately; a timed-out session expires on its own.

## Regression test

`frontend/tests/e2e/specs/admin-login.spec.ts` now has a second test, and `frontend/tests/e2e/fixture-backend.mjs` has a synthetic `fixture-slow-admin` account whose successful login takes six seconds.

Before the fix, the slow test stayed on `/admin` and showed the generic failure even though the fixture authenticated. After the fix, it reached `/admin/dashboard` and rendered the overview.

The fixture's `/api/v1/admin/overview` response was also corrected to the current `counts` / `media_count` / `recent_profiles` / `activity` shape used by `backend/core/content_views.py`. The old fixture shape caused the overview to throw once the dashboard actually rendered; the original login test missed it because it asserted the header before data arrived.

## Evidence (local, isolated)

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npx eslint lib/admin-auth.ts "app/(admin)/admin/page.tsx"` | Pass |
| `npm run build` | Pass |
| `npm run test:unit` | 6 files / 17 tests pass |
| `npx playwright test tests/e2e/specs/admin-login.spec.ts --project=chromium` | 2/2 pass |

The Playwright run used the disposable fixture backend and in-memory data only. `NEXT_PUBLIC_SITE_URL` is inlined at build time, so the E2E build must use the fixture origin (`http://127.0.0.1:14200`); the handover build command in report 50 already does this.

## Not verified

- The real backend/database could not be reached from this shell (`failed to resolve host 'aws-1-eu-west-1.pooler.supabase.com'`), so the exact first-login duration against the real PostgreSQL provider was not observed. The isolated six-second case reproduces the same user-visible failure and the same success after the fix.
- No live/staging login timing, load test or provider cold-start measurement was performed.

## Owner actions

1. Try the first sign-in once more; it should now complete. If it is still slow, sign in once and open the Studio.
2. If every first sign-in is slower than 15 seconds, set `AUTH_UPSTREAM_TIMEOUT_MS` (for example `20000`) in the frontend environment and restart/redeploy the frontend. Keep it below the hosting platform’s request limit.
3. If the new message “The sign-in service is temporarily unavailable” appears repeatedly, check backend/database connectivity and the backend log before changing credentials.
4. Do not add an automatic retry to the login route.

## Files changed

- `frontend/lib/admin-auth.ts`
- `frontend/app/(admin)/admin/page.tsx`
- `frontend/.env.example`
- `frontend/tests/e2e/fixture-backend.mjs`
- `frontend/tests/e2e/specs/admin-login.spec.ts`
- `docs/admin-auth.md`
- `report/51-app-system-guide/10-troubleshooting-for-beginners.md`
- `report/52-first-signin-timeout-fix.md` (this report)
