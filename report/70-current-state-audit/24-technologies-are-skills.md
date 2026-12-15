# Technologies are skills

Local work on `main`. Not committed, pushed or deployed. **Needs `python manage.py migrate` on the owner's database.**

## What changed

- One list for the site: case-study technologies and service technologies are skills. The `Technology` table and the
  service "Technologies (one per line)" text are removed (migration `0039_technologies_are_skills`).
- Public site unchanged in wording: case studies, /work (with its Technology filter) and /services still say
  "Technologies"; the values are the linked, published skills. API field names stay `technologies`.
- Studio: Work and Services editors use the shared skill picker (`components/admin/ui/skill-chips.tsx`) titled
  "Technologies", with "+ Add a new technology" (saved as a skill in a chosen or new group, ticked at once).
  The `portfolio/technologies` admin routes are removed.
- Owner decision: skills and skill groups are public. The migration publishes the existing ones (71 skills, 15 groups
  were drafts and never showed), and new skills/groups are published when created.

## Migration data step

Each technology and each service technology line is matched to a skill of the same profile by name (case ignored);
otherwise a skill is created in a "Technologies" group. Links are copied before anything is removed. Read-only preview
of the owner's data: 3 technologies (2 already skills, 1 new skill), 0 case-study links, 0 services. The data step has
no automatic reverse.

## Verification

Backend 243 tests OK on a throwaway PostgreSQL, including a new migration test; `check` and `makemigrations --check`
clean. Frontend `tsc` 0, eslint clean, unit 206 passed; Playwright 159 passed / 10 skipped, then the one failing spec
(a test clicking the first "Add skill" button, now the fixture's Stack group) was fixed and its group re-run (47 passed).
`lib/schema.generated.ts` regenerated with the backend venv.

## Work: "unable to publish" (400 on POST portfolio/projects)

Cause: the case-study form had no Category field, but the backend requires `category` (and `role`). Reproduced on a
throwaway database: a new case study with an empty category returns exactly that error. Fix (`work-editor.tsx`):
a required Category field with suggestions from existing categories; Your role marked required; Title, Category and
Role are checked before sending, highlighted, and the first is focused and scrolled into view; problems with no field
on screen (e.g. a taken slug) are explained in words. Unit 208 passed (3 new); Playwright 50 passed on the work,
portfolio, services and upload specs (1 new).

## Work: Category is a skill-group dropdown

Category is now a dropdown of the skill groups, with "+ New category…" that creates a skill group (published) from
the case-study page and selects it (an existing name is reused). The case study still stores the name in `category`,
so the public Work filter is unchanged; a saved category that is not a group stays selectable. No database change.
Unit 209 passed; Playwright work/portfolio specs 19 passed (plus a screenshot check, not kept).

## Work: several categories per case study (migration 0040)

A case study now links to one or more skill groups (`Project.categories`, many-to-many); the `category` text field is
removed. Migration `0040_project_categories` links each old category name to the matching group (case ignored) or a
new published group. API: admin `categories` (group ids, at least one); public `categories` (names), so case studies
show "Web · Mobile", and the /work category filter matches any of them (list stays alphabetical). Studio: Categories
are tick boxes with "+ New category" (creates a group and ticks it). Read-only check of the owner's database: last
applied migration is 0038 (0039 and 0040 pending), and there are no case studies yet.

Verification: backend 245 tests OK (new tests for several categories and for migration 0040); tsc 0; eslint clean;
unit 209 passed; Playwright full suite 161 passed / 10 skipped. A first full run had one failure in an unrelated
dashboard test ("Missing cover images"), which passed alone and in a second full run: it is order-dependent.

## Work: back to the list after publishing

Publishing (or Update on a live case study) now returns to /admin/work with the "Case study published." notice;
Save draft stays on the page. Fixed with it: on a new case study, Save draft then Publish created it a second time
(the editor kept POSTing); it now remembers the id after the first save and updates. Unit 210 passed; Playwright work,
portfolio and services specs pass.

## Skills and categories always alphabetical

Backend lists of skills and skill groups are ordered by name, ignoring case (`Lower('name')`): admin lists, /experience
skill groups and their skills, case-study technologies and categories, the /work filters, service technologies, and
the structured-data skills. The Studio sorts at display (`byName` in `ui/skill-chips.tsx`), so a newly added item lands
in its place at once: skill picker, Work categories, Skills tab groups and skills, and the group choice in Edit skill.
Tests: new `test_alphabetical_skills.py` (2) and `skill-order.test.tsx` (2); backend 247 OK; unit 212 passed;
Playwright experience, work, services, portfolio and about specs pass.

## Skills grouped under their first letter

Every Studio list of skills now shows a letter heading (A, B, C…; "#" first for names starting with a digit or symbol)
before each run of names, so it is easy to see where each letter starts. Accents are ignored (É goes under E) and
case is ignored. Helpers: `initialOf` and `byLetter` in `ui/skill-chips.tsx`; style `.studio-letter-row` and
`.studio-letter` in `globals.css`. Where it applies: the skill picker used for jobs, credentials, case-study
technologies and service technologies; the skills inside each group on the Experience › Skills tab; and the Categories
tick boxes on a case study. Screen readers hear each run as a group ("Starting with D", "Categories starting with P");
the picker's letter badge is hidden from them, and on the Skills tab it is a level-4 heading.

Test fix: `work-editor.spec.ts` assumed "Platform" was the first category. When `experience-skills.spec.ts` ran first,
its "Group A/B" groups sorted before Platform and the test failed. It now checks that the first category box gets
focus. This depended on test order and came from the earlier alphabetical change, not the letter headings.

Verification: tsc 0; eslint clean; unit 214 passed (new letter-grouping tests in `skill-order.test.tsx`); Playwright
full suite 161 passed, 10 skipped. Not done: a manual check in the browser. Nothing committed.

## Services page: 400 on the case-study list

/admin/services asked for `GET /api/v1/admin/portfolio/projects` with no `profile`. The backend requires a valid profile
id there and returned 400 ("A valid profile is required."). The page now loads the profile first and then asks for
`portfolio-projects?profile=<id>`, together with skills and skill groups. The e2e fixture backend now returns 400 without
a profile, like the real backend, so this cannot pass unnoticed again. Checked: no other Studio list leaves out a required
profile (services and influences lists do not need one; social links already send it).
Verification: tsc 0; eslint clean; Playwright full suite 161 passed, 10 skipped.
