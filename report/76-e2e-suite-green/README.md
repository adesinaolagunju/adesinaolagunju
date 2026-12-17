# 76 — The 4 pre-existing e2e failures fixed (suite fully green)

- **Date:** 17 December 2026
- **Status:** COMPLETED
- **Context:** reports 73–75 listed 4 Playwright failures that existed before this work (report 73 §5). No product code changed in this task; only tests. No database change, deploy or commit.

## Causes and fixes

| Spec | Cause | Fix |
|---|---|---|
| `dashboard-attention.spec.ts` | The earlier (uncommitted) Studio change "Article editor: back to the list after saving" (`report/70-current-state-audit/24-technologies-are-skills.md`, marked *verification pending*, no tests run at the owner's request) makes Unpublish return to the Insights list with "Draft saved.". The test still waited for the Publish button in the editor bar. | Expects `/admin/insights` and "Draft saved." after each unpublish. |
| `insights-editor.spec.ts` | Same change: after Publish the editor closes, so the "Address (slug)" field is gone. | Expects `/admin/insights`, "Published." and the new article in the list; derives the slug from the title (as `work-editor.spec.ts` already does). |
| `work-editor.spec.ts` | The Work list row now has the title link and an "Edit <title>" link; the test's name match was not exact, so two elements matched. | `exact: true`. |
| `llms.spec.ts` | It asserted that "Private image fixture article" is absent from `llms-full.txt`. That article is **published**; only its cover image is private, and the backend correctly lists the article without the image. The check passed only when `dashboard-attention.spec.ts` ran first and unpublished the article (an order dependency since phase 8b, exposed when that spec started failing halfway). | Replaced with checks that hold in any order: the public "Fixture chapter" is present, and "PRIVATE CHAPTER", "SECRET IDENTITY BODY" and "PRIVATE FIXTURE NOTE" never appear. Scheduled-article and draft checks unchanged. |

This also completes the verification that report 70/24 left pending: saving in the article editor returns to the list with the right message (checked by the two updated specs).

## Test evidence

- The 4 specs plus their files: 7 passed; `llms.spec.ts` alone: 3 passed (order-independent).
- **Full Playwright suite** (production build, fixture backend, run from a scratchpad copy): **169 passed, 0 failed, 10 skipped.**
- ESLint on the specs: clean. Unit and backend suites unaffected (no product code changed): 234 unit / 285 backend as in report 75.

## Files

`frontend/tests/e2e/specs/dashboard-attention.spec.ts`, `insights-editor.spec.ts`, `work-editor.spec.ts`, `llms.spec.ts`.
