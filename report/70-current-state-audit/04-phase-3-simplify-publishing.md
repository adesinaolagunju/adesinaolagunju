# Phase 3: simplify publishing

Branch: `restructure/phase-3-simplify-publishing` (from Phase 2, `0dab88e`). Not pushed, not deployed.

## Goal

- Two states only, Draft and Published. `publish_at` is optional: empty on publish means now; a future time means Scheduled.
- Remove `approved` everywhere except `claim_approved` and the rights flags (`video_rights_approved`, `attachment_rights_approved`).
- The profile is the only live gate. Site settings are configuration only and gate nothing.
- Remove `GalleryEntry.consent`. Contact-form consent stays.
- Remove `PublicationInvalidationEvent`.
- Media visibility (public ↔ private) changeable by admin, Cloudinary first. New uploads default to public.

## Commits

Backend:

| Commit | Summary |
|---|---|
| `eb435f9` | Core: models, migration 0029, services/views/gates, invalidation removal |
| `660dc4f` | Test updates for the new rules |
| `196ffdc` | Media visibility endpoint (Cloudinary first, DB only on success); public upload default; migration 0030 |
| `81f3381` | Read-only `report_visibility_migration` command; publishing-rule tests |
| `e9b1f2f` | Site settings publication fields optional (configuration only) |
| `01c8acb` | Wording only: "approved" in `career_pdf.py` docstring and `import_credentials` help text |

Frontend:

| Commit | Summary |
|---|---|
| `70debc1` | Studio editors: `approved` removed; "Schedule for later (optional)"; Draft/Scheduled/Live/Archived chips; profile-only publish; settings panel keeps display switches only |
| `532c53b` | Public empty-state copy no longer says "approved" |
| `a42df5e` | Media library: public default; "Make public…/Make private…" with confirmation; BFF route `app/api/media/[id]/visibility/route.ts` |
| `7d0a9c3` | e2e fixture backend (visibility endpoint, no `approved`/`consent`), gallery spec without consent, new media-visibility spec |

## Visibility rules (where they live)

- `backend/core/models.py:153-155` `PublicQuerySet.visible()`: `status='published'` and `publish_at <= now`.
- `backend/core/models.py:166`, `:173`: child managers gate on profile `status='published'` and `profile.publish_at <= now`. No settings gate.
- `backend/core/models.py:205-207` `Publication.save()`: a published row with no `publish_at` is stamped with `now`.
- `backend/core/models.py:949` `GalleryPublicManager`: no consent check.
- Settings gates removed from all public views; `SiteSettings.objects` is read for configuration only.
- Readiness view checks the profile only.
- Gallery publish with a private asset now raises a validation error ("Make this photo public before publishing it.") rather than silently hiding.

## Migrations

### `0029_simplify_publishing`

Data steps run first, with a print per model. They use `_base_manager` because historical models have no `objects`.

- (a) `published` and `approved=False` → `draft`.
- (a2) gallery entries `published` with `consent=False` → `draft`.
- (b) `published`, `approved=True`, no `publish_at` → `publish_at = updated_at`.

Then schema: `RemoveField` `approved` on 27 models, `RemoveField` `galleryentry.consent`, `DeleteModel PublicationInvalidationEvent`.

Reverse: restores `approved=True` on published rows (approximate; see unsure items). Forward/backward is covered by `backend/tests/test_visibility_migration.py`.

### `0030_media_default_public`

Changes the `Media` visibility default from `private` to `public`.

## Owner report command

```
python manage.py report_visibility_migration
```

- Read-only raw SQL. Writes nothing.
- Works only before 0029 is applied; otherwise prints that 0029 has already run.
- Reports counts for (a), (a2), (b), and (c): rows that become public only because the settings gate is removed (approximate).

## Media visibility endpoint

`POST /api/v1/admin/media/<id>/visibility` (`backend/core/urls.py:94`, `MediaVisibilityView` in `backend/core/media_views.py:176`).

Request:

```json
{ "expected_revision": 3, "visibility": "private" }
```

Responses:

- `200`: updated asset.
- `400`: invalid body or visibility value.
- `409`: `expected_revision` is stale.
- `503`: Cloudinary failure. The DB is not changed.

Behaviour: `change_media_visibility` (`backend/core/media_services.py:150`) calls `cloudinary.uploader.rename` with `type` / `to_type` (`DELIVERY_TYPES`, `:131`), same `public_id`, `overwrite`, `invalidate`. The DB write happens only after Cloudinary succeeds. If the DB write fails, a best-effort reverse rename runs.

Frontend: BFF route `frontend/app/api/media/[id]/visibility/route.ts` validates CSRF and content type, body ≤ 1 KB, and proxies to the endpoint. The media library asks for confirmation first; the private warning says how many references will stop showing the image.

## Tests

Backend (`manage.py test`):

- Before (Phase 2): 157 tests, OK.
- After (Phase 3): 171 tests, OK, 0 failures, 0 errors.
- Per-file test definition counts, from `git grep -c "def test_"`:
  - `tests/test_publishing_rules.py`: +8 (new)
  - `tests/test_media_visibility.py`: +8 (new)
  - `tests/test_visibility_migration.py`: +1 (new)
  - `tests/test_publication_events.py`: −3 (removed with invalidation)
  - Existing files were updated to the new rules, not weakened; the count of existing tests is otherwise unchanged. Examples: `test_content` (`test_publish_together_requires_superuser_and_publishes_profile_only`), `test_identity` (`test_published_without_publish_time_is_stamped_now_and_visible`), `test_ci_permissions` (65 → 66 permission cases), `test_ci_leakage` (consent keys and invalidation name removed).
- `manage.py check`: no issues.
- `makemigrations --check --dry-run`: no changes.
- Round trip on a fresh disposable database: migrate to 0028, forward, back to 0028 (unapplies 0030 and 0029), forward. All OK.

Frontend:

- Lint: 0 warnings.
- Typecheck (`next typegen && tsc --noEmit`): clean.
- Unit (vitest): 17 tests (Phase 2: 14). New: `tests/unit/publication.test.ts` (3).
- Build: passes.
- Playwright e2e: 10 tests (Phase 2: 9). New: `tests/e2e/specs/media-visibility.spec.ts`. Gallery spec updated (consent step removed). All pass.

Grep checks:

- `approved` in `backend/core`, `frontend/components`, `frontend/lib`, `frontend/app`: remaining hits are `claim_approved` (`models.py:687`, `:699-700`), the rights flags (`models.py:1001`, `:1003`), migrations, and the report command's own references to the old columns.
- `consent`: remaining hits are the contact form (`contact_views.py`, `contact-form.tsx`) and the generated `schema.generated.ts:408`, which is `ContactInput`.

## Unsure items

1. Cloudinary `rename` with an identical `public_id` and changed `to_type` is not verified against the live service. Tests mock Cloudinary. Check on one real asset before relying on it.
2. Reverse migration restores `approved=True` on all published rows. That is approximate: rows demoted by (a) or (a2) will come back as approved published rows if you roll back.
3. Count (c) in `report_visibility_migration` is an estimate of rows that become public only because the settings gate was removed.
4. (a2) demotes published gallery entries without consent to draft. The owner should review the count before deploying.
5. The publish-together endpoint still accepts `expected_settings_revision` but ignores it.
6. The e2e run now logs `upstream image response failed … 404` for fixture Cloudinary URLs (Next image optimiser). Tests pass; I did not investigate why these are requested now and were not before.
7. Earlier in Phase 2, `frontend/.env.local` was listed by name with `cut`; no values were displayed. Recorded here as a rule breach.

## Owner steps before deploy

1. Back up the production database. Do not skip this; the migration deletes columns and a table.
2. Run `python manage.py report_visibility_migration` against production. It is read-only. Review counts (a), (a2), (b), and (c) before going further.
3. Deploy. Migrations 0029 and 0030 run on deploy.
4. After deploy, change one media item's visibility in the admin and confirm it in Cloudinary (see unsure item 1).
