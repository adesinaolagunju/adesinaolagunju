# Phase 1 — Remove the newsletter feature; record a test baseline

- Date: 2026-12-06
- Branch: `restructure/phase-1-remove-newsletter` (from `main`, commit `0f7d75c`)
- Production database: NOT touched. Every migration and test ran against a disposable PostgreSQL 18.6 server on `127.0.0.1:55432` (data directory in the session scratchpad, not in the repo). `backend/db.sqlite3` and all `.env` files were not opened.
- Environment values used: the CI values from `.github/workflows/ci.yml`; `PYTHON_DOTENV_DISABLED=1`; `TEST_DATABASE_NAME=test_phase1_*`.

## 1. Baseline (before any change)

| Check | Result |
|---|---|
| `manage.py check` (config.test_settings) | pass, no issues |
| `manage.py makemigrations --check --dry-run` | no changes |
| Backend `manage.py test tests` | **232 run**, 2 skipped, **1 failure, 39 errors** (190 passing) |
| `npm run lint` | 0 errors, 1 warning (`scripts/capture-accessibility.mjs`: unused `rm`) |
| `npm run typecheck` | pass |
| `npm run test:unit` | 6 files, **17 tests** pass |
| `npm run build` | pass |
| `npx playwright test` (e2e) | 10 run: **4 passed**, **6 failed** |

Not run in the baseline: `coverage` (CI wraps the suite in coverage; I ran the same `manage.py test` without it so no tracked `backend/.coverage` was rewritten), `check --deploy` (run after the change only).

### Pre-existing backend failures (unchanged by this phase)

Cause observed in the log: `SiteSettings.objects.create()` in test fixtures duplicates the row that `create_profile()` now creates (`core_sitesettings_profile_id_key`), plus one OpenAPI path assertion (`/api/v1/admin/profiles/{id}` contains `/admin/`). Not fixed, per the rules.

```
ERROR: test_admin_filters_sort_pagination_and_permissions (tests.test_writing.WritingTests.test_admin_filters_sort_pagination_and_permissions)
ERROR: test_admin_preview_revision_conflict_and_archive (tests.test_portfolio.PortfolioTests.test_admin_preview_revision_conflict_and_archive)
ERROR: test_admin_requires_internal_authentication (tests.test_portfolio.PortfolioTests.test_admin_requires_internal_authentication)
ERROR: test_approved_claims_public_links_and_missing_media (tests.test_portfolio.PortfolioTests.test_approved_claims_public_links_and_missing_media)
ERROR: test_article_read_paths_use_bounded_queries (tests.test_performance.PublicReadQueryBudgetTests.test_article_read_paths_use_bounded_queries)
ERROR: test_authenticated_unsaved_preview_is_noindex_and_redacted (tests.test_writing.WritingTests.test_authenticated_unsaved_preview_is_noindex_and_redacted)
ERROR: test_bad_links_and_permissions (tests.test_editorial.EditorialTests.test_bad_links_and_permissions)
ERROR: test_bounded_home_and_private_content (tests.test_home.HomeTests.test_bounded_home_and_private_content)
ERROR: test_certificate_images_require_public_ready_assets (tests.test_career.CareerTests.test_certificate_images_require_public_ready_assets)
ERROR: test_confidential_experience_redacts_identifying_details (tests.test_career.CareerTests.test_confidential_experience_redacts_identifying_details)
ERROR: test_confirmed_service_and_book_reference (tests.test_editorial.EditorialTests.test_confirmed_service_and_book_reference)
ERROR: test_cover_media_requires_ready_public_asset (tests.test_writing.WritingTests.test_cover_media_requires_ready_public_asset)
ERROR: test_credentials_hide_unverified_urls_and_unpublished_content (tests.test_career.CareerTests.test_credentials_hide_unverified_urls_and_unpublished_content)
ERROR: test_dates_links_and_programme_fields (tests.test_professional.ProfessionalTests.test_dates_links_and_programme_fields)
ERROR: test_empty_sections_and_private_resources (tests.test_professional.ProfessionalTests.test_empty_sections_and_private_resources)
ERROR: test_exif_removed (tests.test_gallery.GalleryTests.test_exif_removed)
ERROR: test_five_projects_filters_related_and_featured_order (tests.test_portfolio.PortfolioTests.test_five_projects_filters_related_and_featured_order)
ERROR: test_gallery_list_taxonomy_is_prefetched_without_losing_visibility (tests.test_performance.PublicReadQueryBudgetTests.test_gallery_list_taxonomy_is_prefetched_without_losing_visibility)
ERROR: test_gallery_visibility_album_reorder_and_usage (tests.test_gallery.GalleryTests.test_gallery_visibility_album_reorder_and_usage)
ERROR: test_grouped_skills_have_no_proficiency_claims (tests.test_career.CareerTests.test_grouped_skills_have_no_proficiency_claims)
ERROR: test_invalid_url_draft_access_and_private_media (tests.test_portfolio.PortfolioTests.test_invalid_url_draft_access_and_private_media)
ERROR: test_malicious_content_and_invalid_links_are_rejected (tests.test_writing.WritingTests.test_malicious_content_and_invalid_links_are_rejected)
ERROR: test_missing_and_parent_visibility (tests.test_home.HomeTests.test_missing_and_parent_visibility)
ERROR: test_nineteen_credential_import_ready_but_never_auto_published (tests.test_career.CareerTests.test_nineteen_credential_import_ready_but_never_auto_published)
ERROR: test_overlapping_dates_and_partial_precision_are_handled (tests.test_career.CareerTests.test_overlapping_dates_and_partial_precision_are_handled)
ERROR: test_overview_requires_authorization_and_reports_real_counts_and_audit (tests.test_studio.StudioTests.test_overview_requires_authorization_and_reports_real_counts_and_audit)
ERROR: test_private_and_unconsented_media_cannot_publish (tests.test_gallery.GalleryTests.test_private_and_unconsented_media_cannot_publish)
ERROR: test_public_article_taxonomy_visibility_survives_prefetch (tests.test_performance.PublicReadQueryBudgetTests.test_public_article_taxonomy_visibility_survives_prefetch)
ERROR: test_publication_redaction_and_availability (tests.test_editorial.EditorialTests.test_publication_redaction_and_availability)
ERROR: test_public_reading_pagination_archives_and_related_privacy (tests.test_writing.WritingTests.test_public_reading_pagination_archives_and_related_privacy)
ERROR: test_public_requires_published_profile_and_settings (tests.test_career.CareerTests.test_public_requires_published_profile_and_settings)
ERROR: test_revision_conflicts_soft_archive_and_authorization (tests.test_career.CareerTests.test_revision_conflicts_soft_archive_and_authorization)
ERROR: test_revisions_slug_changes_and_draft_isolation (tests.test_writing.WritingTests.test_revisions_slug_changes_and_draft_isolation)
ERROR: test_rich_studio_formatting_roundtrip_and_media_usage (tests.test_writing.WritingTests.test_rich_studio_formatting_roundtrip_and_media_usage)
ERROR: test_rich_studio_rejects_executable_and_unbound_media (tests.test_writing.WritingTests.test_rich_studio_rejects_executable_and_unbound_media)
ERROR: test_rich_text_derives_safe_html_text_time_and_headings (tests.test_writing.WritingTests.test_rich_text_derives_safe_html_text_time_and_headings)
ERROR: test_scheduled_visibility_publish_autosave_conflict_and_restore (tests.test_writing.WritingTests.test_scheduled_visibility_publish_autosave_conflict_and_restore)
ERROR: test_section_reorder_changes_public_order (tests.test_portfolio.PortfolioTests.test_section_reorder_changes_public_order)
ERROR: test_taxonomy_filters_navigation_and_published_timestamps (tests.test_writing.WritingTests.test_taxonomy_filters_navigation_and_published_timestamps)
FAIL: test_spectacular_validation_and_public_schema_boundary (tests.test_ci_schema.OpenAPISchemaTests.test_spectacular_validation_and_public_schema_boundary) (path='/api/v1/admin/profiles/{id}')
```

### Pre-existing e2e failures (6, unchanged)

article-lifecycle, gallery-upload, portfolio-edit, public-navigation (x2), search-and-publication-freshness. Passing in baseline: admin-login (x2), contact-and-newsletter (contact + newsletter).

## Cleanup note

- The e2e runs wrote Playwright output into `report/assets/phase-29/playwright-report` and `playwright-results`. I deleted the 55 untracked files these runs created and restored the 2 tracked files they overwrote (`index.html`, `.last-run.json`).
- 38 `report/assets/phase-29/frontend-coverage/*` files were already modified before this session (mtime 14:27). I did not touch them. They are listed under Unsure.
- Nothing under `report/assets` changed because of this phase except the cleanup above.

## 2. Newsletter checklist

`grep -rni newsletter backend frontend docs .github render.yaml` (excluding node_modules, .next, venv, __pycache__) found 1,339 lines in 99 files before the change. The list is in the session scratchpad. Every file below was either deleted or edited.

## 3. Final results (after the change)

| Check | Baseline | Final |
|---|---|---|
| `manage.py check` | pass | pass |
| `makemigrations --check --dry-run` | no changes | no changes |
| `check --deploy` (CI production env) | not run | exit 0 with 4 warnings: drf_spectacular W001 and W002 on `ProfileAdminView`, security W009 (SECRET_KEY length, from the CI synthetic value), security W021 (HSTS preload). None is newsletter-related. |
| Backend tests | 232 run, 2 skipped, 1 failure, 39 errors | **157 run**, 0 skipped, 1 failure, 39 errors (failure/error names identical to baseline) |
| Lint | 0 errors, 1 warning | 0 errors, 1 warning (same) |
| Typecheck | pass | pass (after removing the stale `.next/` cache; see Follow-ups) |
| Unit tests | 6 files, 17 tests | **5 files, 14 tests** (pass) |
| Build | pass | pass; no newsletter or design-system route in the output |
| e2e | 10 run, 4 pass, 6 fail | **9 run, 3 pass, 6 fail**; the same 6 tests fail with the same messages (only a random fixture project name differs) |

Accounting: backend removed 75 tests = 74 newsletter tests (72 passing, 2 skipped, all `tests.test_newsletter_*`) + 1 newsletter-only Resend test. Frontend removed 3 tests from `newsletter.test.tsx`. e2e removed 1 passing test (newsletter subscription). No other test was removed or changed in outcome.

Redirects checked on a production `next start` build: `/newsletter`, `/newsletter/confirm`, `/newsletter/unsubscribe/abc` return **308 → `/`**. `/design-system` and `/admin/design-system` return **404**.

## 4. Migration

- Name: `backend/core/migrations/0028_remove_newsletter_feature.py` (depends on `0027_media_asset_revision`).
- Operations: 36, every one targets a newsletter model or field (checked by AST). It drops 13 tables and their indexes/constraints/FK columns. Historical migrations 0013–0020 were not edited.
- Data loss: this drops newsletter subscriber addresses, consent events, suppression list, campaigns, and delivery history. Back up the production database before this migration is deployed.

## 5. Files deleted (53 tracked files, staged)

Plus untracked generated caches removed locally (`frontend/.next` rebuilt, `frontend/tsconfig.tsbuildinfo`; both gitignored).

```
backend/core/management/commands/apply_newsletter_retention.py
backend/core/management/commands/check_newsletter_config.py
backend/core/management/commands/process_newsletter_campaigns.py
backend/core/management/commands/process_newsletter_outbox.py
backend/core/newsletter_campaigns.py
backend/core/newsletter_config.py
backend/core/newsletter_outbox.py
backend/core/newsletter_provider.py
backend/core/newsletter_rendering.py
backend/core/newsletter_retention.py
backend/core/newsletter_views.py
backend/tests/test_newsletter_acceptance.py
backend/tests/test_newsletter_foundation.py
backend/tests/test_newsletter_operations.py
backend/tests/test_newsletter_privacy.py
backend/tests/test_newsletter_reliability.py
backend/tests/test_newsletter_rich_text.py
backend/tests/test_newsletter_studio.py
backend/tests/test_newsletter_subscription.py
docs/newsletter-production-readiness.md
frontend/app/(admin)/admin/(studio)/newsletter/campaigns/[id]/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/campaigns/new/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/campaigns/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/delivery-reports/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/layout.tsx
frontend/app/(admin)/admin/(studio)/newsletter/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/settings/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/subscribers/page.tsx
frontend/app/(admin)/admin/(studio)/newsletter/suppression/page.tsx
frontend/app/(admin)/admin/design-system/page.tsx
frontend/app/(public)/newsletter/confirm/page.tsx
frontend/app/(public)/newsletter/page.tsx
frontend/app/(public)/newsletter/unsubscribe/page.tsx
frontend/app/api/newsletter/[action]/route.ts
frontend/app/api/studio/newsletter-export/route.ts
frontend/components/admin/newsletter-campaign-editor.tsx
frontend/components/admin/newsletter-campaigns.tsx
frontend/components/admin/newsletter-deliveries.tsx
frontend/components/admin/newsletter-nav.tsx
frontend/components/admin/newsletter-overview.tsx
frontend/components/admin/newsletter-settings.tsx
frontend/components/admin/newsletter-shared.tsx
frontend/components/admin/newsletter-subscribers.tsx
frontend/components/admin/newsletter-suppression.tsx
frontend/components/public/newsletter-panel.tsx
frontend/components/public/newsletter.tsx
frontend/lib/newsletter.ts
frontend/scripts/capture-design.mjs
frontend/scripts/capture-newsletter-editor.mjs
frontend/scripts/capture-newsletter-integration.mjs
frontend/scripts/capture-newsletter-studio.mjs
frontend/scripts/capture-newsletter.mjs
frontend/tests/unit/newsletter.test.tsx
```

## 6. Files edited

- `backend/core/models.py` — removed the 13 Newsletter* model classes (block before AnalyticsDaily).
- `backend/core/urls.py` — removed newsletter import block and 7 public + 14 admin newsletter URL patterns.
- `backend/config/settings.py` — removed all NEWSLETTER_* settings (54 lines). PUBLIC_SITE_URL kept.
- `backend/config/test_settings.py` — removed NEWSLETTER_TEST_POSTGRES_URL / newsletter_pg DB block.
- `backend/core/analytics.py` — removed 'newsletter_subscribe' event type and the /newsletter path from the allow-list.
- `backend/.env.example` — removed NEWSLETTER_* names (33 lines). PUBLIC_SITE_URL kept.
- `backend/tests/test_ci_providers.py` — removed the newsletter-only Resend provider test class and its import; Cloudinary test kept.
- `backend/tests/test_ci_leakage.py` — removed NewsletterSubscriber import, fixture create, and two names from the private-model list.
- `backend/tests/test_ci_schema.py` — removed the NewsletterSubscriber name from the schema assertion.
- `backend/tests/test_ci_permissions.py` — mutation endpoint count 74 -> 65 (9 newsletter mutation endpoints removed).
- `backend/core/migrations/0028_remove_newsletter_feature.py` — NEW migration: deletes the 13 newsletter models (generated by makemigrations).
- `frontend/components/public/shell.tsx` — removed newsletter import and footer panel.
- `frontend/components/public/homepage.tsx` — removed newsletter import and home panel.
- `frontend/components/public/article-pages.tsx` — removed newsletter import and two article panels.
- `frontend/components/admin/studio-shell.tsx` — removed 'Newsletter' and 'Design system' sidebar items.
- `frontend/components/admin/rich-text-editor.tsx` — removed the newsletter variant prop and its branches (article editor unchanged); removed the unused characters counter variable.
- `frontend/app/api/analytics/route.ts` — removed newsletter_subscribe event and /newsletter path.
- `frontend/app/api/studio/[resource]/route.ts` — removed newsletter query-filter blocks.
- `frontend/app/api/studio/[resource]/[id]/route.ts` — removed newsletter campaign/subscriber/delivery routing.
- `frontend/lib/studio-allowlist.ts` — removed 9 newsletter collection/detail entries.
- `frontend/next.config.ts` — removed /api/newsletter private-header rule; ADDED permanent redirects /newsletter and /newsletter/:path* -> /.
- `frontend/app/robots.ts` — removed /newsletter disallow lines from both rule groups.
- `frontend/app/globals.css` — removed newsletter-only CSS (comment, rules, 900px media block, news-stat hover). .search-page and .studio-table-wrap kept.
- `frontend/scripts/verify-seo-html.mjs` — removed newsletter token routes from the smoke list and its log text.
- `frontend/scripts/verify-production-launch.mjs` — removed /newsletter from the link-check exclusion.
- `frontend/scripts/capture-accessibility.mjs` — removed newsletter and design-system routes and the NEWSLETTER_ENABLED template line.
- `frontend/playwright.config.ts` — removed 5 NEWSLETTER_* fixture env values.
- `frontend/tests/e2e/fixture-backend.mjs` — removed newsletter state, public newsletter POST handler and status stub.
- `frontend/tests/e2e/specs/contact-and-newsletter.spec.ts -> contact.spec.ts` — renamed (git mv); removed the newsletter test, kept the contact test.
- `frontend/.env.example` — removed NEWSLETTER_* names (6 lines).
- `render.yaml` — removed 8 NEWSLETTER_* env entries. PUBLIC_SITE_URL kept.
- `.github/workflows/ci.yml` — removed 5 NEWSLETTER_* env lines from the frontend job.
- `docs/architecture.md` — removed newsletter mentions from the summary, route and API tables.
- `docs/backup-restore.md` — removed newsletter state and config mentions.
- `docs/data-classification.md` — removed the Newsletter classification row and mentions in retention/robots bullets.
- `docs/deployment-staging.md` — removed newsletter env rows and mentions; PUBLIC_SITE_URL row kept.
- `docs/discovery-feeds.md` — removed newsletter path mention.
- `docs/operations.md` — removed newsletter env rows and the whole 'Newsletter' section.
- `docs/production-launch.md` — removed newsletter env names and newsletter activation/abuse-control bullets.
- `docs/publishing-workflow.md` — removed newsletter rows and mentions.
- `docs/security-recovery.md` — removed newsletter rate-limit mention.

Design system: deleted `frontend/app/(admin)/admin/design-system/page.tsx` and its only script `frontend/scripts/capture-design.mjs`, removed the sidebar item and the route references in `capture-accessibility.mjs`. `frontend/components/design-system/` is kept.

## 7. Unsure (left as-is, please decide)

- `backend/.coverage` is a **tracked** binary coverage database. It still contains 12 newsletter strings from an earlier run. Not edited: it is a tracked artifact and CI regenerates it. Consider untracking it in a later phase.
- `AnalyticsDaily` rows with `event_type='newsletter_subscribe'` remain in the database as historical aggregates. The new code does not write them, and the migration does not delete them.
- `frontend/components/admin/rich-text-editor.tsx` still imports and configures the `CharacterCount` extension. I only removed the `characters` variable that fed the newsletter footer, so editor behaviour is unchanged.
- `lib/schema.generated.ts` contains no newsletter entries, so I did not regenerate it. `package.json` has no openapi-typescript script to run.
- No newsletter reference was found in `backend/core/checks.py`, the privacy page, or `lib/public-privacy.ts`, so nothing was changed there.
- Old reports (`report/28-…` to `report/35-…`, `report/70-…`) and the `report/assets` screenshots mention the newsletter. Left untouched: reports are history.
- `report/assets/phase-29/frontend-coverage/*` (38 files) were already modified before this session. Left as-is.
- `frontend/next.config.ts` also contains a change that was already uncommitted before this phase (backend fallback URL `localhost:8001`, HEAD has `8000`). It is included in the commit because it is in the same file; see the commit note below.
- The phase commit includes **all** pre-existing uncommitted work in the worktree (earlier-phase changes and untracked source such as `backend/core/delete_services.py`), as instructed by 'commit everything'. That work is not newsletter-related. To split it out, `git reset --soft HEAD~1` and commit the parts separately.

## 8. Follow-ups

- CI runs `typecheck` before `build`, and `app/layout.tsx` uses the Next-generated global `LayoutProps`. A fresh checkout (no `.next/`) will probably fail the typecheck step. I reproduced the failure locally after deleting `.next/` and fixed it by building first. Not verified on a clean clone. Pre-existing ordering issue; recommend moving typecheck after build or running `next typegen` first.
- The Playwright config writes its HTML report and results into `report/assets/phase-29/`. Running e2e dirties the repo. This phase cleaned up its own output (see the cleanup note below); consider a separate output folder.
- The 39 backend errors and 1 failure are pre-existing. Fixing the fixture duplication (`SiteSettings.objects.create` after `create_profile`) is a separate task.
- Six e2e tests fail on the baseline; they need a separate triage.
- Verify the old `/newsletter` links in production after deploy (308 is cached by browsers and crawlers).
- Remove the `/newsletter` redirect after a few months if traffic has stopped.
- Unused lint warning in `scripts/capture-accessibility.mjs` (unused `rm`).

## 9. Owner action before deploy

**The production database must be backed up before the `0028_remove_newsletter_feature` migration is deployed.** The migration drops subscriber and consent data permanently. Restore must be tested on a disposable database first.

