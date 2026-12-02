# Identity editor improvements

## Completed
- **Slug auto-suggest**: new identity sections auto-suggest anchor slug from title (slugified, editable). Existing sections do not overwrite slug on title edit.
- **Move up/down for every kind**: reorder UI shown for all identity kinds, scoped within the same kind. Backend `IdentityReorderView` now accepts `{profile, kind, items}` and still accepts legacy `{profile, chapters}` for chapter reorder compatibility.
- **Restore archived sections**: archived rows show "Restore" action; PATCH sets `status: "draft"` with revision check.
- **Public page + warning per row**: each section row shows "Appears on: My story/Journey/Philosophy/Vision/About..." and warns when `published` but `is_private`.
- **Body required in UI for non-milestone kinds**: form marks Body required, enforces client-side non-empty check, and textarea uses `required` for non-milestone kinds.

## Verification
- Frontend: `npm run -s lint` pass (after removing unused helper), `npm run -s typecheck` pass.
- Backend: `tests.test_identity` started in background (`--keepdb`); check final shell output for pass/fail.

## Notes
- Backend reorder is backward-compatible with existing chapter reorder payloads.
- No commit/push; no db.sqlite3/.env/secrets touched.
