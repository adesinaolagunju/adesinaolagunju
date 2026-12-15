# Studio: identity-section editing and a two-day sign-in

Local work on `main`. Not committed, not pushed, not deployed. No production database, migration or hosted service was
used; the backend suite ran against a throwaway PostgreSQL on `127.0.0.1:55432`.

## 1. Editing a Profile section returned `400 Bad Request`

**Reported.** Saving a section on Profile (`…/admin/profile`) returned `400` from
`PATCH /api/v1/admin/identity/19` (317-byte response).

**Cause.** The section editor always put the section's `kind` in the request. The backend treats `kind` as fixed once
a section exists and rejects any PATCH that carries it (`IdentityAdminDetail.patch` →
`ValidationError('Profile and kind cannot be changed.')`), which produces the observed validation body. The editor also
offered a Type selector while editing, even though that choice could not be honoured.

**Fix.**

- `frontend/components/admin/profile-page.tsx`: the PATCH payload now contains only the editable fields
  (`title, body, slug, is_private, status` plus `expected_revision`). `kind` and `profile` are sent only on create.
  The Type selector appears only for a new section; each saved section already shows its type in the list.
- `frontend/tests/e2e/fixture-backend.mjs`: the fixture now rejects `profile`/`kind` on identity PATCH, matching the
  backend, so the e2e test cannot pass while the real backend would fail.
- `frontend/tests/e2e/specs/studio-foundation.spec.ts`: after creating a section the test edits it and checks the new
  title, exercising the failing path.
- `backend/tests/test_identity.py`: new test asserts a PATCH with `kind` is rejected with 400 and the same PATCH
  without it succeeds.

The same review found the Experience editor sending its fixed `profile` on PATCH; the backend rejects that too. Its
save now omits `profile` for existing entries, and the fixture mirrors the rule.

## 2. Sign-in now lasts two days

**Behaviour before.** The server-side session and refresh token were 30 days, but the browser's access cookie was only
15 minutes and the access token 60 minutes. The Studio refreshed on 401, so an idle tab depended entirely on that
refresh. Two views could notice the expiry at the same time and send the same refresh token twice; the backend treats
the second use as replay and revokes the whole session, which shows up as being logged out far too early.

**Changes.**

- `backend/config/settings.py`: `ADMIN_SESSION_DAYS` default 30 → **2**. The access token (60 minutes) and refresh token
  (30 days) are still capped by `session.expires_at` in `issue_token`, so the refresh token cannot outlive the session.
- `frontend/app/api/admin/[action]/route.ts`: `admin_refresh` cookie max age 30 days → **2 days**, and `admin_access`
  15 → **60 minutes** to match the token it carries.
- `frontend/lib/studio-client.ts`: concurrent refresh attempts in a page share one in-flight request, so a shell check
  and a data request cannot replay the same token and revoke the session.
- `backend/.env.example`, `docs/environment.md`: the three admin token/session variables are documented.
- `backend/tests/test_auth.py`: new test asserts the session expiry is two days from login, the refresh token ends with
  the session, and the access token lasts the configured 60 minutes.

This is a fixed two-day sign-in from the moment of login, not a sliding window: refreshing does not move the session
expiry. The owner can raise `ADMIN_SESSION_DAYS` (up to 90) if a longer window is preferred.

## 3. Verification

| Check | Result |
| --- | --- |
| `backend/manage.py test tests` (throwaway PostgreSQL) | 242 tests, OK |
| `manage.py check` | no issues |
| `manage.py makemigrations --check --dry-run` | no changes |
| `npx tsc --noEmit --incremental false` | exit 0 |
| `npm run lint` | exit 0 |
| `npx vitest run` | 31 files, 189 tests passed (with the default 5s timeout the run saw transient timeouts on this host; rerun with `--testTimeout=15000 --hookTimeout=15000` passed cleanly) |
| `npm run gen:api:check` (with `BACKEND_PYTHON=backend/venv/bin/python`) | up to date |

`gen:api:check` must use the backend virtualenv interpreter, as CI does. The system `python3` has a different
drf-spectacular version and generates a schema with a two-line difference.

## 4. Not verified

- **No browser click-through this session.** The local frontend/backend were not exercised in a browser; the Supabase
  DNS failure reported earlier may still affect the hosted database.
- **Playwright was not run.** It rebuilds `.next` and needs the dev server stopped. The updated profile/section and
  experience tests are therefore unrun.
- Both dev servers must be restarted to load the new settings and frontend bundle.

## 5. Owner actions and warnings

- **Restart the backend and frontend.** The two-day session and 60-minute access cookie are read at startup.
- Existing sessions keep their old `expires_at`; sign in again to get a two-day session.
- **Delete remains irreversible** (from report 18). This report adds no new destructive behaviour.
- The GitHub token is still embedded in the git remote URL. Rotate/revoke it and use a plain remote URL (not done here,
  per policy).
