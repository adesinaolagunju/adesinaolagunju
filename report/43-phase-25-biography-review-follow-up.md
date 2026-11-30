# Phase 25 follow-up — private biography draft preparation

**Gate: BLOCKED for Phase 25 completion.** Following the owner's permission to continue, an opt-in command now prepares the requested biography as a private review draft. It was tested only against disposable test data; no owner database was modified and no content was published.

## Implementation

- `backend/core/management/commands/import_biography_review.py` targets an explicitly selected profile and active superuser. It defaults to a dry run; `--force` creates a private, unapproved draft identity chapter with an empty public body and the owner-supplied Nokia 2700 and Gmail dates in the private `source_note`. It creates a content audit record in the same transaction. An existing matching section is left unchanged, including owner edits.
- `backend/tests/test_biography_review_import.py` tests two dry runs, creation, repeat execution without overwriting an edit, audit creation and exclusion from the public identity manager.
- No migration, dependency, API route, UI or environment variable was added. The earlier read-only manifest command and existing Studio identity editor remain available, but are not a complete source-mapped import review queue.

## Verification

From the repository root:

```text
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests.test_biography_review_import --verbosity 1
Ran 1 test in 0.113s
OK
```

The synthetic test key is not a production secret. Environment variable names: `DATABASE_URL`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`. Full regression, browser checks and frontend build were not rerun for this backend-only follow-up; see `report/42-phase-25-content-import-editorial-approval.md` for the preceding run. No screenshot was generated because no UI changed.

## Use, security and remaining work

With an explicitly approved safe database target, an operator may run `manage.py import_biography_review --profile <id> --owner <username>` to inspect the dry run and add `--force` to create the draft. This command does not publish. Review and explicitly approve wording and date precision in Studio before any publication. Existing private response and authorization boundaries remain in effect; no new public endpoint is created.

Evidence-backed import of the five projects and 19 certificates, six editorial pillars, source-mapped persistent review queue, and the requested comprehensive end-to-end verification remain incomplete. See report 42 for source discovery, security concerns and outstanding Phase 24B cache limitations. Existing records are not overwritten, even if the matching slug was created manually; resolve such collisions in Studio rather than forcing an update.

## Rollback

Remove the two new follow-up files if authorized. No migration was added. If an operator later creates a draft, its removal or modification should be separately authorized and performed through the existing administrative workflow; preserve audit records.
