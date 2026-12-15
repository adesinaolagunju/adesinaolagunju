# Studio: add and edit forms open in a dialog

Local work on `main`. Not committed, not pushed, not deployed. No database, migration or hosted service was used.

## 1. What changed

Add and edit forms no longer open underneath or beside their list. They open in a dialog over the page.

- **New component:** `frontend/components/admin/ui/form-dialog.tsx` (`FormDialog`). It uses the native `<dialog>`, so focus
  moves into it and returns to the button that opened it, Escape and the backdrop work, and the page behind is inert.
  Closing is the caller's decision: Escape, the Close button and a backdrop click call `onRequestClose`, so unsaved changes
  can be checked first. Styles are in `frontend/app/globals.css` (`.studio-dialog`).

Converted:

| Screen | Before | Now |
| --- | --- | --- |
| Profile: section add/edit (Story, Timeline, Philosophy, Pillars) | form under the list | dialog |
| Profile: social links "Add link" | form under the list | "Add link" button opens a dialog |
| Gallery: albums "New album" / edit | form under the list | dialog |
| Gallery: "Edit photo" | panel under the grid | dialog |
| Media: image details | panel under the grid | dialog |
| Influences | editor beside the list | dialog, list is full width |
| Initiatives | editor beside the list | dialog, list is full width |
| Experience (jobs, education, credentials) | editor beside the list | dialog, list is full width |
| Services | editor under the list | dialog |
| Insights: new topic / new tag | form under the list | "New topic" / "New tag" button opens a dialog |

Closing an influences, initiatives or experience editor with unsaved changes asks first, as before. Deleting the entry
that is open closes its dialog without asking.

## 2. Left as they are

- **Articles and case studies** (`/admin/insights/...`, `/admin/work/...`) are full pages with rich text, revision
  history and many sections. They are routes, not panels, so they stay as pages. Moving them into a dialog would be a
  separate change.
- **Experience skill groups** (add group, add skill, move skill) are one-line inline inputs inside a card. They are not
  list-and-form screens, so they stay inline.
- **Media upload review** and **photo upload review** are the batch step after choosing files, so they stay on the page.
- **Profile creation** (the first-run page) stays a page.

## 3. Verification

| Check | Result |
| --- | --- |
| `npx tsc --noEmit --incremental false` | exit 0 |
| `npx eslint` on the changed admin files | exit 0 |
| `npx vitest run --testTimeout=15000 --hookTimeout=15000` | 31 files, 189 tests passed |

One unit test changed: the experience credentials test now presses "New entry" first, because the editor opens on
request. jsdom has no `showModal`, so `FormDialog` sets the `open` attribute there.

Not verified: no browser check of the dialogs on `localhost:3005` (focus, backdrop, Escape, and layout on a phone-width
screen), and the Playwright specs were not run. The e2e specs that open the Story form and the experience form still
locate the same fields by role, but they were not run.

Restart the frontend dev server to load the change.

## 4. Redesign (the first popup was rejected)

Screenshots of the first version showed it pinned to the top-left corner (Tailwind resets the dialog's `margin`), the
title printed twice in editors, a toolbar band mid-form, and the required `*` on its own line.

Now: centred, rounded, blurred backdrop, one title with a close (×) button, scrolling body, buttons fixed at the bottom
(primary on the right, delete on the left), near full width on phones.

Behaviour changes and fixes:

- A click outside no longer closes the popup (it replaces the backdrop-click note in section 1).
- Influences, initiatives, experience, services, photo and image-details popups close after a successful save.
- Save errors show inside the popup; before, they were hidden on the page behind it.
- Escape in the image picker no longer also closes the form underneath.
- "Make public/private" in the media list no longer opens the details popup.
- Discarded edits are forgotten, so the discard question is not asked a second time.
- **Regression from report 20, fixed:** Story and Pillars had lost their Title field and were saved as "Chapter" or
  "Pillar". Only Philosophy kinds have no title. Entries created in the meantime need their titles corrected.
- The e2e fixture rejected any `profile` on PATCH for initiatives and services; the backend rejects only a different
  one. The strict rule is now limited to career records.

Verification, superseding section 3: `tsc` exit 0; `eslint components` no errors; unit tests 189 passed; Playwright
157 passed, 10 skipped. Browser tests and screenshots ran on a throwaway copy of the frontend with the fixture backend,
not on the live dev server or database.

## 5. Experience save failed with "Check the highlighted fields"

`POST career/organizations` returned 400 "This value is already in use": the editor tried to create an organisation whose
slug already existed (its list is reloaded only after a fully successful save, and different spellings can share a slug).
Reproduced on a throwaway database. Now the editor re-reads the list before creating, reuses a name match, and otherwise
picks a free slug. Generated entry slugs are also made unique. Experience, initiatives, influences and services editors
now name the problem instead of "Check the highlighted fields". Unit tests: 190 passed after a stub correction.

## 6. Experience > Skills: edit and delete

Each group and skill now has Edit and Delete. Edit opens a popup (name; for a skill also its group). The address (slug)
is kept, so a rename changes no page address. Delete asks first and is permanent. A group that still has skills is not
sent to the server: the page says to move or delete its skills first (the database protects them). Four unit tests added
(experience editor: 9 pass); tsc and eslint clean. Not checked in a browser.
