# 03 — Identity editor (`/admin/profiles/[id]/identity`)

## Purpose

Identity sections hold the narrative content: biography chapters, acknowledgements, values, mission, vision, philosophy and dated timeline milestones. They are also the source for the public About, My story, Journey, Philosophy and Vision pages.

The editor starts every new section as a **private draft**. Nothing is public until you explicitly make it shareable, approve it, publish it and give it a due publish time — and the parent profile and site settings are also public.

## Screen layout

- Left: **Sections** card with New section, the list, and per-row Move up/Move down for every kind (scoped within kind), Restore on archived sections, and Archive.
- Right: **New private section** or **Edit section** form.
- Breadcrumbs: Studio → Profiles → Profile → Identity.
- Header text: “Create private drafts, then explicitly approve and publish what may be shared.”

Each list row shows:

- Title (click to edit)
- `kind · status · private/shareable`
- Public page label (e.g. About, My story, Journey, Philosophy, Vision)
- Warning when section is published but still marked private
- Move up / Move down (for every kind, scoped within kind; disabled at ends)
- Restore (archived sections only; sets status to draft with revision check)
- Archive

The backend returns the list ordered by `kind`, then `position`, then `id`, so the list is grouped by kind name rather than by a single chronological order. Public ordering is different; see the bottom of this file.

## Field reference

| # | UI label | Field | Required | Type / limit | Default | Backend rules | Public effect |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Section type | `kind` | Yes | Select: Biography chapter, Acknowledgement, Value, Mission, Vision, Philosophy, Timeline milestone | `chapter` on a new section | Immutable after creation. `kind` is one of `chapter`, `acknowledgement`, `value`, `mission`, `vision`, `philosophy`, `milestone`. | Determines which public page uses the section. |
| 2 | Title | `title` | Yes | Text, 200 | Empty | `CharField(max_length=200)`, non-blank | Heading in lists and public pages. |
| 3 | Anchor slug | `slug` | Yes | Text, 120, `[a-zA-Z0-9_-]+` | Auto-suggested from Title for new sections; editable | `SlugField(max_length=120)`; unique per profile among non-archived sections for the same kind. UI auto-suggests from title for new/unsaved sections and does not overwrite an existing saved slug. | Anchor/fragment identifier; uniqueness is per kind, so the same slug can exist under different kinds. |
| 4 | Text | `body` | Conditional | Multiline, max 20000 | Empty | `TextField(blank=True)` in model, but backend validation requires body for every kind except `timeline_milestone`. UI marks Body required for non-milestone kinds. | Main narrative body. |
| 5 | Known precision | `date_precision` | Only for milestones | `""` (Undated), `year`, `month`, `day` | `""` | Only milestones may have dates. Empty means undated. | Public date label and milestone ordering. |
| 6 | Year | `year` | When precision is set | Number, 1–9999 | Empty | Must be present and 1–9999 when precision is set. | Displayed in the date. |
| 7 | Month | `month` | For month/day precision | Number, 1–12 | Empty | Required for month/day; forbidden for year precision. | Displayed in the date. |
| 8 | Day | `day` | For day precision | Number, 1–31 | Empty | Required for day precision; must form a real calendar date. | Displayed in the date. |
| 9 | Private source note | `source_note` | No | Multiline, no model max | Empty | `TextField(blank=True)` | **Never** included in public responses. Use for sources, rights notes or editorial reminders. |
| 10 | Keep this section private | `is_private` | No | Checkbox, default checked | `true` | Public identity manager filters `is_private=False`. | If checked, the section never appears publicly, even if published and approved. Editor shows a warning when section is published but still private. |
| 11 | Status | `status` | Yes | `draft`, `published`, `archived` | `draft` | Standard publication gate. Archived sections can be restored via Restore action (sets `draft`, requires `expected_revision`). | `archived`/`draft` hidden. |
| 12 | Approved for publication | `approved` | No | Checkbox | Off | Must be true for visibility. | Gate. |
| 13 | Publish at (your local time) | `publish_at` | No | `datetime-local`; blank → `null` | `null` | Must be due for visibility. | Gate. |
| — | Position | `position` | No | Integer, default 0 | `0` | Positive integer in the model; used for ordering. Move up/down available in UI for every kind, scoped within kind. | Controls order among same-kind sections. |
| — | Revision | `revision` | Read-only | Integer | `1` on create | Increments on every save, archive, restore and reorder. | Concurrency token. |

### Date rules in detail

- Dates are **only** allowed for `kind=milestone`. Putting a date on any other kind is rejected.
- A milestone may be undated (precision empty and all components empty).
- Once a precision is chosen:
  - `year`: year required; month and day must be empty.
  - `month`: year and month required; day must be empty.
  - `day`: year, month and day required; the combination must be a real calendar date.
- The UI clears month/day when precision changes. It also hides fields that do not apply.
- There is no timezone on identity dates; they are calendar dates, not timestamps.

### Section kinds and public pages

| Kind | Used by |
| --- | --- |
| `chapter` | My story, About/Profile. |
| `acknowledgement` | About/Profile. |
| `value` | Philosophy (when no philosophy/mission content? see rule below), About/Profile. |
| `mission` | Philosophy and Vision (both gate on mission), About/Profile. |
| `vision` | Vision, About/Profile. |
| `philosophy` | Philosophy, About/Profile. |
| `milestone` | Journey, About/Profile. |

The public page visibility helper is:

- About and Profile: always show.
- My story: only if at least one `chapter` exists.
- Journey: only if at least one `milestone` exists.
- Philosophy: only if at least one of `philosophy`, `value`, `mission` exists.
- Vision: only if at least one of `vision`, `mission` exists.

All sections are returned in one public identity response; each page filters by kind.

## Creating a section

1. Press **New section**. The form resets to kind `chapter`, private checked, draft, not approved, no publish time.
2. Choose the section type. This is the only time you can choose it.
3. Fill title and anchor slug. Add the text.
4. If it is a milestone, choose a precision and the date parts.
5. Add a private source note if useful. It will never be public.
6. Uncheck **Keep this section private** if it should be shareable.
7. Set status `published`, check **Approved for publication**, and set a publish time.
8. Press **Save section** (disabled until something changes).

The section is created with `POST /api/studio/identity` and the selected profile.

## Editing a section

- Selecting a row loads it into the form.
- The kind selector is disabled; the backend also rejects `profile` or `kind` in a PATCH.
- Saving sends `PATCH /api/studio/identity/{id}` with every editable field plus `expected_revision`.
- A stale revision returns `409`.
- The revision increments on save.

## Archiving and restoring a section

- Archive asks: “Archive this section? It will no longer appear publicly.”
- It is a soft delete: `DELETE /api/studio/identity/{id}` with `expected_revision` sets `status=archived` and increments the revision.
- Archived sections show a **Restore** button. Restore sends `PATCH /api/studio/identity/{id}` with `status: "draft"` and `expected_revision`; it increments revision and returns the section to draft.
- There is no permanent delete.
- Archived sections still appear in the Studio list.

## Reordering sections

All section kinds can be reordered, scoped within the same kind.

- Move up/Move down swaps the selected section with its neighbour among sections of the same kind, sorted by position then id.
- The request sends the **complete** section list for that profile and kind, each with its id and revision, to `POST /api/studio/identity/reorder` as `{profile, kind, items:[...]}`. (Legacy `{profile, chapters:[...]}` is still accepted by backend for chapter compatibility.)
- The backend requires the list to contain every non-archived section for that profile/kind exactly once. A missing/extra/duplicate section or a stale revision returns `409`.
- Positions are rewritten starting at 0. Only sections whose position actually changed get a revision bump and audit event.
- Reordering prompts to discard unsaved edits first.

## Public ordering

Public identity returns:

1. all non-milestone sections ordered by `position`, then `id`;
2. then milestones ordered by year, month, day (undated last), then `position`, then `id`.

Inside a page, sections are rendered in the order returned. Because all non-milestones come before milestones, a Journey page shows milestones after any non-milestone sections (though the page filters to milestones anyway).

## Gotchas

- **Private by default.** A new section starts private. Publishing it while “Keep this section private” is still checked will not make it public. The editor warns when a section is published but still private.
- **Site settings required.** Public identity requires the profile and site settings to be public. Identity alone is not enough.
- **Kind is permanent.** You cannot change a chapter into a milestone; create a new section and archive the old one.
- **Position is UI-managed by Move controls.** The UI does not expose a raw position input; use Move up/down within the same kind.
- **Archived content remains in the list.** Use Restore to set it back to draft, then edit/publish as needed.
- **Anchor slug uniqueness is per kind.** The same anchor slug can be reused across different kinds, but not within one kind for the same profile among non-archived sections.
- **Slug auto-suggest is assistive.** It fills slug from title for new sections; you can edit it, and saved section slugs are not auto-overwritten.
- **Body required in UI for non-milestones.** Backend also requires body for all kinds except timeline milestones.

## Filled-in examples (fictional)

### Chapter

| Field | Example |
| --- | --- |
| Section type | Biography chapter |
| Title | `Early years` |
| Anchor slug | `early-years` |
| Text | A few paragraphs of narrative. |
| Private source note | `Interview notes, 2026; not for publication.` |
| Keep private | Unchecked when ready |
| Status / approved / publish time | `published` / checked / a past or current time |

### Milestone

| Field | Example |
| --- | --- |
| Section type | Timeline milestone |
| Title | `First software role` |
| Anchor slug | `first-software-role` |
| Text | One or two sentences about the milestone. |
| Precision | `month` |
| Year | `2021` |
| Month | `6` |
| Day | Empty (not required for month precision) |
| Keep private | Unchecked |
| Status / approved / publish time | `published` / checked / due |

### Philosophy value

| Field | Example |
| --- | --- |
| Section type | Value |
| Title | `Clarity over cleverness` |
| Anchor slug | `clarity-over-cleverness` |
| Text | A short statement of the value. |
| Date fields | Unused (values cannot have dates). |
| Keep private | Unchecked |
| Status / approved / publish time | `published` / checked / due |
