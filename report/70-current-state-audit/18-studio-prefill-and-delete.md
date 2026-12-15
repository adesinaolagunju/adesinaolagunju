# Studio: filled-in forms and real delete

Local work on `main`. Not committed, not pushed, not deployed. No production database, migration or `.env` was used
for testing; the backend suite ran against a throwaway PostgreSQL on `127.0.0.1:55432`.

## 1. Forms now open with the saved values

**Cause.** The Studio profile editor read the profile *list* response, which only carries a summary
(`id, slug, display_name, status, revision`). Every other field therefore started blank, and saving Basics would then
send the blanks — which is how Brand statement, Highlights and Closing invitation could be wiped.

- `frontend/components/admin/profile-page.tsx`: after loading the list, it now loads the single profile
  (`GET /api/studio/profiles/<id>`) before rendering the editor.
- `backend/core/content_views.py`: `ProfileAdminView.get` now includes `portrait` (built from the profile's
  `core.siteprofile` portrait `MediaUsage`), so the portrait control opens with the current image.
- `frontend/components/admin/experience/experience-editor.tsx`:
  - the organisation/institution/issuer box opens with the linked organisation's name (a blank box would unlink it on
    save), falling back to `organization_name`/`issuer_name`;
  - the certificate image opens with the current image: the API returns `attached_media_id`, while the form field is
    `media_asset_id`, so the editor maps it on load.

Other editors already loaded full records (their list endpoints use the same serializers as detail), so no change was
needed there.

## 2. Delete now really deletes

The backend already supported explicit permanent deletion (`permanent_requested` + `delete_permanently`, which writes a
`deleted` audit entry). The Studio was calling DELETE without `permanent`, so the backend archived the row. Every
Studio delete now sends `{ expected_revision, permanent: true, confirm: true }` and says "Delete", with a
"This cannot be undone" warning in the confirmation.

Affected: profile sections, social links, photos, albums, topics (categories), tags, articles, case studies, services,
experience (jobs/education/credentials/skills), initiatives, influences.

- `backend/core/gallery_views.py`: deleting an album is now a real delete that first unlinks its photos (they stay in
  the gallery without the album). Without that, the database would block the delete. Imports tidied (`F` merged into
  `django.db.models`).
- `frontend/lib/studio-proxy.ts`: a delete refused because other content still references the item keeps the backend's
  explanation (`delete_blocked`) instead of being replaced by the generic 409 message.
- `frontend/components/admin/insights/insights-list.tsx`, `work/work-list.tsx`, `services/services-editor.tsx`: bulk
  actions are renamed Delete, and a refused bulk action keeps its error visible after the list reloads.

Unchanged on purpose: the Inbox "Archive" is a message folder (it already has "Delete permanently"), and DELETE without
`permanent` still archives for any other client that relies on that behaviour.

## 3. Tests

Added:

- `backend/tests/test_studio_delete_prefill.py`: admin profile returns every editable field plus the `portrait` key;
  album permanent delete removes the row and audits it; deleting an album keeps its photo (unlinked); deleting a topic
  removes it.
- `frontend/tests/e2e/specs/profile-prefill.spec.ts` (not run — see below).
- `frontend/tests/e2e/fixture-backend.mjs`: profile list returns a summary only; a confirmed `permanent` DELETE removes
  the record and an unconfirmed one archives, matching the backend; profile PATCH stores the home-page fields.
- `backend/tests/test_permanent_delete.py`: the old "album is protected" test now asserts the new behaviour (album is
  removed, photos survive unlinked).

Run and passed:

| Check | Result |
| --- | --- |
| `backend/manage.py test tests` (throwaway PostgreSQL) | 240 tests, OK |
| `manage.py check` | no issues |
| `manage.py makemigrations --check --dry-run` | no changes |
| `npx tsc --noEmit --incremental false` | exit 0 |
| `npm run lint` | exit 0 |
| `npx vitest run` | 31 files, 189 tests passed |
| `npm run gen:api:check` | up to date after regenerating `lib/schema.generated.ts` |

`gen:api:check` failed before any regeneration: two fields (`enquiry_url`, contact `email`) had lost their
`Format: uri` / `Format: email` annotations, drift that predates this change. `lib/schema.generated.ts` was regenerated
(2 comment lines removed) and the check now passes.

## 4. Not verified

- **End-to-end Playwright was not run.** It rebuilds `.next` and needs the dev server stopped; the handoff marked it
  optional. The new `profile-prefill.spec.ts` and the fixture changes are therefore unrun.
- Browser verification of delete/prefill on `localhost:3005` against the real Supabase data was not done here.

## 5. Warnings / owner actions

- **Delete is now irreversible.** Items archived by the old behaviour are still in the database; pressing Delete on
  them removes them for good. A topic that still has articles, or an initiative that still has programmes, is refused
  with the reason shown.
- If Basics was saved while the fields were blank before this fix, Brand statement, Highlights and Closing invitation
  may already be empty; retype them once.
- The GitHub token is still embedded in the git remote URL. Rotate/revoke it and move the remote to a plain URL (not
  done here, per policy).
- Both dev servers must be restarted to pick up the changes.
