# Profile: timeline and philosophy entry fields

Local work on `main`. Not committed, not pushed, not deployed. No database, migration or hosted service was used.

## What changed

The Studio calls the Timeline group's entries "tagline" in the request; the code has no such name. The Timeline group
(`milestone` kind) is the only section with date fields, so it is the one changed.

**Timeline (`frontend/components/admin/profile-page.tsx`)**

- Removed: the Title and Text fields.
- Added: **Date** (no date / year / month / exact date, the existing `DateWithPrecision` control), stored in the
  section's `date_precision`, `year`, `month`, `day`.
- **Milestone** is the entry's name. It is saved as the section's `title`, which the backend requires.
- The slug still follows the Milestone name (under More options).
- A timeline save always sends the date, so clearing a date clears it on the server.

**Philosophy (Philosophy, Mission, Vision, Core value)**

- Removed: the Title field and the slug field.
- The backend still requires a title, so it is set from the kind's name: Philosophy, Mission, Vision or Value.
- The slug is generated from that name. If another entry of the same kind already has it, the slug gets `-2`, `-3`, and
  so on (`uniqueSlug`). Existing entries keep their saved title and slug on edit.

**Public About page (`frontend/components/public/about-page.tsx`)**

- A philosophy entry whose title is just its kind name no longer shows the kind badge twice ("Mission" / "Mission").
  Entries with a custom title show the badge as before.

## Choices to check

- A milestone with no date is allowed (as before). Its text is no longer on the form, so a new milestone has an empty
  body and the public timeline shows only its name and date. Existing body text is not changed by an edit.
- Philosophy titles are generic kind names. If you want a custom heading per entry, the title field has to come back.

## Verification

| Check | Result |
| --- | --- |
| `npx tsc --noEmit --incremental false` | exit 0 |
| `npx eslint` on the two changed files | exit 0 |

Not verified: no browser check on `localhost:3005`, and no e2e test was added for the new fields. The existing e2e
Profile tests only cover the Story (chapter) section, which is unchanged.
Restart the frontend dev server to load the change.
