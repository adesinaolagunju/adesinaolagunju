# Phase 25 — Content import and editorial approval

**Gate: BLOCKED.** A small read-only credential review-manifest command was added, but Phase 25's import and editorial approval workflow is not complete. No owner content was imported or published.

## Scope and source discovery

- Found a potentially relevant legacy source at `Documents/Old adesinaolagunju/app/data/certificates.ts`. A simple count finds 20 lines matching its indented `id:` pattern, not the requested 19; this is not a verified count of eligible certificates. Dates include machine-readable day values alongside month-only display text; do not assume the day is evidence of an exact issue date.
- No master brand book, official guide, or `certificates.ts` was found within the repository. Project reports exist in other directories under `Documents`; their existence alone does not establish that five projects are approved for publication. Their selection and public status require owner review.
- The earlier design-system phase already implemented five brand colours in `frontend/app/globals.css`; this phase did not independently verify them against a supplied brand book. Six evidence-backed editorial pillars were not located or seeded.
- The requested Nokia 2700 and first Gmail story was not placed in a database draft. The owner supplied the story in the request, but a safe, persistent source-linked review workflow has not been built. No private book was uploaded.

## Changes and limitations

- Added `backend/core/management/commands/review_import_manifest.py`: a **read-only** command taking an explicitly supplied JSON list and source reference, generating a metadata-only JSON manifest of credential slugs, source indices and basic warnings. It checks duplicate identifiers within the supplied list and avoids echoing candidate titles or descriptions. Run `manage.py review_import_manifest --file <json-file> --source-ref <reference>`. Its `source-ref` is operator-supplied and is printed; do not put secrets or private excerpts there.
- Added `backend/tests/test_import_manifest.py`: synthetic repeated-run determinism, duplicate warning, title non-disclosure and invalid-identifier tests. Both repeated runs are executed by the test without database access or writes.
- This is **not** an importer, a complete validation of the existing import format, a persistent review queue, or a check against records already in a database. It does not parse TypeScript, create private notes, resolve uncertain dates, or prevent collisions across distinct source files. Its stable identifiers depend on supplied slugs or title-derived slugs; they are not globally stable source IDs.
- The existing `import_credentials` command and Studio career editor are unchanged. That command can create drafts with explicit `--force`, but does not itself implement this phase's source-mapped approval queue. No real-data dry-run of that importer was performed.
- No new frontend, API route, migration, dependency or environment variable was added. No screenshots were produced: no new UI was implemented. Existing authenticated Studio previews and publishing controls are not claimed as the requested import review queue.

## Verification

Commands from repository root; the test key and cloud name shown are synthetic fixtures, not credentials. `DATABASE_URL` was unset for these isolated commands; `config.test_settings` uses an in-memory test database.

```text
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected.

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 172 tests in 84.937s
OK (skipped=4)

git diff --check
passed (tracked diff only).
```

The four skipped tests require PostgreSQL. The full suite includes two new manifest tests; the repeated synthetic dry-run was identical and, because the command does not write, could not overwrite database records. This does **not** prove that a real-data import run twice avoids duplicates or overwrites.

From `frontend/`:

```text
npm run lint                         # passed
npm run typecheck                    # passed
env -u DATABASE_URL CLOUDINARY_CLOUD_NAME=test-cloud npm run build
# compiled successfully and generated 71/71 static pages
```

Environment variable names used: `DATABASE_URL`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `SECRET_KEY`, `CLOUDINARY_CLOUD_NAME`. No secrets or production values are included. No production database, deployed application, live email or external media upload was used.

## Remaining work and owner actions

1. Confirm the intended brand book and official guide, approve colour and pillar evidence, and identify five projects and 19 eligible certificates. Resolve the discrepancy in the legacy file and identify the correct date precision and assets.
2. Implement an idempotent, source-mapped importer with persistent private review notes, the biography draft and explicit protected approval UI with validation and previews. Test real candidate mapping using isolated data and repeat both dry-run and import against existing records without overwrites.
3. Do not upload the private book or publish records until the owner approves each one. Missing media must remain empty rather than fabricated.
4. Prior Phase 24B limitations remain: publication invalidation events are not delivered by a durable processor; do not enable shared caching based on them.

## Rollback

Remove the two new Phase 25 source/test files and this report if rollback is authorized. No migration or imported data requires rollback. Existing uncommitted work, credentials and Git configuration must be preserved.
