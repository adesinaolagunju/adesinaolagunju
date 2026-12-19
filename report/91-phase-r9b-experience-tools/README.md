# 91 — Phase R9 part 2: organisation merge, the skills board, jobs grouped by organisation

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R9 part 2 of 3.
- **Plan:** `report/72-ui-ux-redesign-proposal/08-admin-studio-restructure.md` §6 (Experience, Organisations, Skills
  rows); roadmap row R9.
- **Database:** no migration. Two new owner-only endpoints (§2). No deploy, no commit.

---

## 1. What you get

**Experience has a fifth tab, Organisations.** It lists every employer, school and issuer:
- each row shows its status and how often it is used ("2 jobs · 1 credential", or "Not used");
- **Possible duplicates** sit in a box at the top. Two names count as the same organisation when they match once
  case, accents, punctuation, "&" and legal forms (Ltd, Limited, Inc, LLC, PLC, Co, the…) are ignored. A one-letter
  typo in a long name counts too ("Universty of Lagos"). Each pair has a **Review and merge** button;
- **Merge selected:** tick any two or more organisations and merge them, even when the names differ;
- **The merge dialog** asks which one to keep. It suggests the most used one, then a published one, then one with a
  website. It says what will happen: "2 entries move to “Acme Ltd”. The other organisation is deleted. This cannot
  be undone." The merge then:
  - moves every job, education entry and credential to the kept organisation;
  - fills in its website or description from the others if it has none;
  - deletes the others;
  - publishes the kept one if a merged one was on your site, so no job loses its organisation name publicly (you are
    told when this happens);
- **Edit** changes the name, website and description;
- **Delete** works only for an organisation nothing uses. Otherwise it explains which entries use it and points you
  to merging instead.

**Jobs are grouped under their organisation.**
- The current or most recent organisation comes first, and within each group the newest role comes first.
- Each group shows its number of roles and has **"+ Add another role here"**, which opens a new job with the
  organisation already filled in.
- Every entry, on all three tabs, shows its years ("2020 – now"), and credentials show their issuer. The plain
  status words are replaced by the same status badges as the rest of the Studio.

**Skills open as a board.**
- Groups are columns and skills are cards.
- **Drag a card** to another column to move it, or use its **⋯ menu** (Move to › group, Rename, Delete), which works
  from the keyboard and on touch screens.
- **The star** features a skill.
- Each card says where the skill is used: "Used in 1 project, 1 service", or "Not used yet".
- **Board / List** switches to the old A–Z list, and the choice is remembered.
- On a phone the columns stack.

## 2. What was built

| Area | Files |
|---|---|
| Usage counts and the merge (backend) | `backend/core/career_tools_views.py` (new): `GET /api/v1/admin/career/usage?profile=` and `POST /api/v1/admin/career/organizations/merge`. Both are owner-only, never cached and excluded from the schema. The merge runs in one transaction with row locks, and every organisation must send its current revision (otherwise 409). Each moved entry's revision goes up, so an editor open elsewhere gets a conflict instead of overwriting. Two audit events: `merged` and `merged-away`. Routes are in `core/urls.py`, before the generic career routes. |
| Proxy | `lib/studio-allowlist.ts` (`career-usage`); `app/api/studio/career/merge-organizations/route.ts` (new; CSRF-checked, body at most 8 KB). The public cache refreshes after the merge through the existing `career` tag. |
| Duplicate finding, wording, suggestion (pure) | `frontend/lib/career-tools.ts` (new) |
| Organisations tab | `frontend/components/admin/experience/organisations-tab.tsx` (new) |
| Skills board | `frontend/components/admin/experience/skills-board.tsx` (new): native drag and drop, plus the ⋯ menu as the keyboard and touch path |
| Experience screen | `experience-editor.tsx`: the fifth tab, grouped jobs (`groupEntries`), the entry line, status chips, the board inside the Skills tab, and move and feature actions |
| e2e fixture | `tests/e2e/fixture-backend.mjs`: the usage and merge handlers |
| Styles | `frontend/app/globals.css`: `.org-*`, `.exp-*`, `.skills-*`, tokens only |

## 3. Tests

| Check | Result |
|---|---|
| Backend | **328 OK** (323 before). New `tests/test_career_tools_r9.py` (5 tests): the merge moves jobs, education and credentials, fills website and description, publishes the kept one when needed, deletes the others and writes the audit events; a stale revision returns 409 and changes nothing; other profiles, self-merges, repeated ids and an empty list are rejected; the usage counts; both endpoints need a session. `test_ci_permissions` now counts 72 mutation endpoints (+1, the merge), and it checks the new one rejects anonymous and non-owner callers. `makemigrations --check`: no changes. `gen:api:check`: up to date. |
| Frontend unit (Vitest) | **326 passed** (315 before; +11). New `tests/unit/career-tools.test.ts` (7): name keys, duplicate groups and typos, no false match on short names, usage wording, a malformed reply, the keep suggestion and the merge sentence. The Experience editor tests add 4: board usage, ⋯ › Move to and the star; finding duplicates, the suggestion and the merge request; refusing to delete a used organisation and merging a hand-picked selection; jobs grouped newest first with "Add another role here". The 4 older Skills tests now switch to List first, and so does the older e2e `experience-skills.spec.ts`. |
| Playwright e2e | New `experience-tools-r9.spec.ts` (3 tests): duplicate → merge → jobs under one organisation → "Add another role here"; the board moves a skill **by dragging**, then back from the **keyboard** (⋯ menu), stars it, and List is remembered; axe on Organisations, Skills and Jobs in light and dark: **0 serious or critical findings.** **Full suite: 246 passed, 0 failed, 10 skipped** (see §6.1). |
| `tsc`, `eslint`, `lint:colours` | clean |

## 4. Decisions
- **Merging deletes the merged organisations.** Nothing points at them any more, and keeping empty copies would bring
  the duplicates back. The audit log records both sides.
- **Only the kept organisation's name is used.** To keep a merged one's spelling, choose that one to keep, or rename
  the kept one afterwards (Edit).
- **The kept organisation is published when a merged one was public.** Otherwise those jobs would lose their
  organisation name on the public site.
- **Duplicate detection is deliberately cautious:** the same name once noise words are removed, or one letter apart
  in names of at least six letters. Anything else can be merged by ticking it.
- **Drag and drop is native HTML.** It needs no new library. It does not work on touch screens or from the keyboard,
  so the ⋯ menu does the same job there.
- **Gallery and Initiatives move to part 3,** with bulk upload. The shared list is built for items that open on their
  own page; these open in a popup.
- **Not built:** organisation logos (proposal §6). They need a public display, which is still on the R7 deferred list.

## 5. Screenshots (`assets/`)
- `01-organisations-duplicates.png`: two possible duplicates, one of them a typo.
- `02-merge-dialog.png`
- `03-jobs-grouped.png`
- `04-skills-board-light.png`
- `05-skills-move-menu.png`: the ⋯ menu with Move to.
- `06-skills-board-dark.png`
- `07-skills-board-phone.png`: the columns stacked.

All are from the fixture backend, with organisations, jobs and skills added by the capture spec.

## 6. Warnings
1. **e2e:** the first full run had 245 passed, **1 failed** and 10 skipped. The failure was the older
   `experience-skills.spec.ts`: it used the A–Z list, which is no longer the default. It now clicks List first (the
   board has its own spec). **The clean full re-run had 246 passed, 0 failed and 10 skipped** (the passes include the
   scratch-only capture specs).
2. **Not verified in your real Studio.** The proposal counted about 6 duplicates among your 22 organisations. Open
   Experience › Organisations and check that the suggested pairs are right before merging. **A merge cannot be
   undone.**
3. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- Review the duplicates in Experience › Organisations (§6.2).
- Commit when you are happy.

## 8. Next: R9 part 3
- bulk upload for certificates (drop several images, fill in the details in a table) and the gallery (album chosen in
  the upload dialog);
- the Gallery and Initiatives lists;
- a timeline editor;
- publish-with-children on the backend;
- autosave drafts for the other editors.
