# 68 — Profile editor field guide & plain-English docs sync

## Scope
Updated `report/59-profile-editor-field-guide/*` and plain-English/docs files so field names, screens, and behaviours match the app after recent UI/backend changes. Removed or corrected stale statements describing features that do not exist.

## Files changed

### `report/59-profile-editor-field-guide/`
- `README.md`: added post-change update note covering identity/career/portfolio/media changes.
- `01-routes-access-and-flows.md`: identity row now notes per-kind move, restore, public-page label, published-but-private warning.
- `03-identity-editor.md`: major update. Documented slug auto-suggest (editable, not overwritten on saved sections), Move up/Move down for every kind scoped by kind, Restore for archived sections (`PATCH status=draft` with `expected_revision`), public page label + published-but-private warning, Body required in UI for non-milestone kinds, reorder payload `{profile, kind, items}` with legacy chapters compatibility, revision bumps on restore/reorder.
- `04-career-editor.md`: Skill Group marked required in UI (was documented as not marked required).
- `05-portfolio-editor.md`: added technology Archive button behavior; added start/end month/day inputs by precision; documented automatic dropping of completely empty nested rows on save; clarified empty gallery-row save behavior.
- `06-media-library.md`: replaced stale “no edit endpoint / cannot be changed in Studio / no pagination in dialog” behavior with Edit details (alt/caption/credit/focal, `expected_revision` revision checks), reference count/labels, 20-per-page + Load more, and explicit note that visibility cannot be changed through metadata edit (private->public remains separate explicit confirmed action).
- `07-publication-validation-and-api-reference.md`: updated identity reorder/revision semantics, media PATCH endpoint/pagination/references/revision, technology archive UI note, reorder audit wording.
- `08-operator-checklist-and-troubleshooting.md`: added/updated troubleshooting for required skill group, empty portfolio rows auto-dropped, date precision month/day inputs, technology archive, identity published-but-private warning/restore, media edit details/pagination.

### Docs / plain-English
- `docs/identity-cms.md`: documented per-kind reorder, restore, slug autosuggest, body-required UI for non-milestones, public-page/warning indicators, kind-scoped reorder complete set.
- `docs/media-library.md`: documented PATCH metadata edit endpoint, paginated Load more, edit details/references, revision conflict checks, visibility-change rejection for metadata edit.
- `docs/career.md`: documented Skill Group required in UI.
- `docs/portfolio.md`: documented precision month/day inputs, empty nested rows dropped on save, technology Archive button with revision check.
- `docs/admin-studio.md`: linked identity per-kind reorder/restore and portfolio technology archive in feature summary.
- `report/51-app-system-guide/06-media-and-photos.md`: added Edit details, Load more pagination, reference counts, visibility-metadata constraint.

## Removed/corrected stale claims
- Identity reorder “chapters only” / “reorder all chapters” — replaced with per-kind reorder scoped by kind; restore documented.
- Media “no edit endpoint / cannot be changed in Studio / no pagination in dialog / up to 100 results” — replaced with Edit details, revision checks, 20/page + Load more, references.
- Portfolio technology “no Archive/Delete control in UI” — replaced with Archive button.
- Career skill Group “UI does not mark field required” — replaced with required UI.
- Portfolio date fields missing month/day inputs — documented.
- Portfolio empty nested row save failure risk — documented auto-drop behavior.

## Validation
- Docs/report edits only; no runtime code changed in this pass.
- Searched for stale phrases (`chapters only`, `no edit endpoint`, `cannot be changed in Studio`, `no pagination in the dialog`, `There is no Archive/Delete control for technologies`, old skill-group required note) — none remain in updated guide/docs scope.

## Notes
- No `backend/db.sqlite3` or `.env` touched. No secrets printed. No commit/push performed.
