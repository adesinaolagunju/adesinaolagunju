# UI gap fixes

## Completed
- **Career skills**: marked Skill `Group` as required in Studio UI (`frontend/components/admin/career-editor.tsx`); select now has required/disabled placeholder and UI label `*`.
- **Portfolio nested rows**: on save, completely empty nested rows are dropped before payload send: sections require slug/title/body; metrics require label/value/evidence or approved claim; links require label/url or public flag; gallery rows require asset/caption/confidential/non-default role. Prevents save failures from accidental empty rows.
- **Portfolio date precision**: added start/end month/day inputs when precision is `month` or `day`; precision changes clear irrelevant date parts.
- **Portfolio technologies**: added Archive button per technology (confirmation, DELETE with `expected_revision`, status archived via backend).

## Verification
- Frontend: `npm run -s lint` pass; `npm run -s typecheck` pass.

## Notes
- No backend/db changes; uses existing portfolio technology DELETE/archive endpoint.
- No `backend/db.sqlite3`/`.env` touched; no secrets printed; no commit/push.
