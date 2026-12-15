# HANDOFF: Skills grouped by first letter — COMPLETED (15 Dec 2026)

Latest report: `report/70-current-state-audit/24-technologies-are-skills.md` (section "Skills grouped under their first
letter"). Studio skill lists (picker, Skills tab, case-study Categories) show A–Z letter headings. Verified: tsc, eslint,
unit 214, Playwright 161 passed / 10 skipped. Nothing committed; restart `npm run dev` to see it.

---

# HANDOFF: Studio identity editing and two-day sign-in — COMPLETED (11 Dec 2026)

Latest report: `report/70-current-state-audit/19-studio-identity-edit-and-session.md`.
Previous task (prefill + real delete): `report/70-current-state-audit/18-studio-prefill-and-delete.md`.

## What changed

- **Identity section edit 400 fixed.** The Profile editor sent the fixed `kind` on PATCH; the backend rejects it
  (`Profile and kind cannot be changed.`). PATCH now sends only editable fields, the Type selector is create-only, and
  the e2e fixture mirrors the backend rule. Experience saves also stop resending `profile`.
- **Sign-in lasts two days.** `ADMIN_SESSION_DAYS` default 2; refresh token capped at the session expiry; access token
  60 minutes with the `admin_access` cookie aligned to 60 minutes; `admin_refresh` cookie 2 days. Concurrent refreshes
  in a page share one request so a double refresh cannot be treated as replay and revoke the session. Variables are in
  `backend/.env.example` and `docs/environment.md`.

## Verified

- Backend suite 242 tests OK (throwaway PostgreSQL on `127.0.0.1:55432`), `check`, `makemigrations --check`.
- `tsc --noEmit`, `npm run lint`, `vitest run` (189 tests), `gen:api:check` with the backend venv interpreter.
- Not run: Playwright e2e (needs the dev server stopped) and any browser click-through.

## State

Nothing was committed, pushed or deployed. Both dev servers must be restarted to load the settings and frontend
changes. Existing sessions keep their old expiry; sign in again for the two-day window.

Optional follow-ups: run `SKIP_BACKEND_WAIT=1 npm run build:e2e && npx playwright test` after stopping `npm run dev`;
rotate the GitHub token embedded in the git remote URL (not done here, per policy).
