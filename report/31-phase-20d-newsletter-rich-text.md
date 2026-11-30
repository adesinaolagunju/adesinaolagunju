# Phase 20D — Rich-text newsletter campaign editor

**PARTIALLY IMPLEMENTED — completion criteria not fully met.** Rich-text drafts, server-side rendering, revision-aware saving and frozen campaign content are implemented. Dedicated published-content pickers, CTA insertion, a dedicated editorial workspace and full browser-to-real-backend verification remain outstanding. Keep live newsletter sending disabled pending the independent Phase 20C operational and privacy limitations.

## Implemented

- Added structured Tiptap campaign bodies, cover asset and alt text, revision number and existing `updated_at` last-saved timestamp. Existing plain-text campaigns render without a data rewrite.
- The newsletter editor reuses the existing Tiptap toolbar and media library. It supports heading, paragraph, bold, italic, underline, lists, blockquote, divider, links, image selection, cover selection, undo/redo, selected-image alt text, word/character counts, manual save and unsaved-change protection. Once a draft has been saved initially, subsequent changes are debounced and serialized for autosave. Backend revision checks return conflict rather than overwriting a newer rich-text edit.
- Server rendering canonicalizes image URLs against ready public media assets, validates an allowlist of nodes and HTTP(S) links, rejects unsupported embeds and unsafe links, escapes content, and derives HTML and plain text. Referenced assets receive media-usage records. Email preheader is rendered in the HTML.
- Preview, test email and campaign delivery call the same renderer. New campaign activations snapshot rendered body, subject, preview text, sender address/name, mailing address and privacy URL; unsubscribe URLs remain recipient-specific. Previously activated legacy snapshots use their existing fallback behavior.
- Draft deletion requires confirmation and rejects campaigns with snapshots or delivery/test-delivery records. Duplication copies document and cover into an independent draft without deliveries.

## Files and migration

- Backend: `backend/core/models.py`, `backend/core/newsletter_rendering.py` (new), `backend/core/newsletter_campaigns.py`, `backend/core/newsletter_views.py`, `backend/core/migrations/0018_phase20d_campaign_rich_text.py`, `backend/tests/test_newsletter_rich_text.py` (new).
- Frontend: `frontend/components/admin/newsletter-subscribers.tsx`, `frontend/components/admin/rich-text-editor.tsx`, `frontend/scripts/capture-newsletter-editor.mjs` (new).
- Evidence: `report/assets/phase-20d/` and this report. No dependencies or environment-variable names added.
- Migration `0018` adds nullable rich body and cover fields and a revision counter; it was applied only to isolated disposable test databases. No production data or `backend/db.sqlite3` was migrated.
- Existing protected `/api/v1/admin/newsletter/campaigns` and detail/action routes now accept structured body, cover fields and expected revision, and support confirmed draft deletion. Studio remains `/admin/newsletter`. No public newsletter-content or subscriber API was added.

## Verification

Commands from `backend/`, with `DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key`:

- `venv/bin/python manage.py makemigrations core --name phase20d_campaign_rich_text` — generated migration 0018.
- `venv/bin/python manage.py check` — no issues.
- `venv/bin/python manage.py makemigrations --check --dry-run` — no changes detected.
- `venv/bin/python manage.py test tests.test_newsletter_rich_text --verbosity 2` — initial three tests passed; a fourth image/cover test was subsequently added.
- `venv/bin/python manage.py test tests --verbosity 1` — final run: 100 tests passed. The rich-text tests cover creation, preview, escaped script text, unsafe URL and embed rejection, revision conflict, duplication, draft deletion restrictions, public media canonicalization/usage, preheader and frozen sender/content under mocked provider delivery.

Commands from `frontend/`:

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `CLOUDINARY_CLOUD_NAME=test-cloud npm run build` — passed; 56 static pages generated.
- `NEWSLETTER_SCREENSHOT_DIR=../report/assets/phase-20d node scripts/capture-newsletter-editor.mjs` — passed. It interacts with the real frontend editor, types and formats content, selects mock media, saves, reopens and opens preview using a local **mock backend**. The initial run failed because it clicked preview before the asynchronous list refreshed; a wait was added and subsequent runs passed.
- Synthetic fixture screenshots: [desktop editor](assets/phase-20d/editor-desktop.png), [tablet editor](assets/phase-20d/editor-tablet.png), [mobile editor](assets/phase-20d/editor-mobile.png), [desktop preview](assets/phase-20d/preview-desktop.png), [mobile preview](assets/phase-20d/preview-mobile.png). The preview shown by this browser fixture is supplied by its mock backend and is **not evidence of actual Django-rendered email**; backend tests separately verify the real renderer.
- `git diff --check` from root passed for tracked changes.

No live email, production migration, deployment or credential changes occurred.

## Limitations and remaining work

- The editor is embedded in the existing newsletter page, not a dedicated premium editorial workspace. Published article and portfolio search/insertion and a distinct CTA-button node are not implemented; authors can use ordinary HTTP(S) links.
- Initial creation requires manual save before autosave begins. Failed saves show an error and stop automatic retries until another edit or manual retry; no conflict-resolution UI or durable offline queue exists. Browser tests do not prove concurrent request behavior against PostgreSQL.
- The browser fixture does not connect the actual frontend to Django, upload to Cloudinary, validate actual HTML previews or exercise duplication via UI. Real-device, screen-reader and email-client compatibility testing remains pending. Registered-image behavior is covered by isolated backend tests, not a real Cloudinary service.
- Some email elements use semantic HTML rather than comprehensive email-client-tested inline styling. Preview text and rendered HTML are frozen for newly activated campaigns, but already active legacy snapshots cannot retroactively freeze sender details.
- Existing Phase 20C transactional-email reliability, per-client abuse protection, retention and delivery-concurrency concerns remain unchanged and are outside this phase. No live Resend domain or email delivery was verified.

## Rollback

Remove only the Phase 20D changes listed above while preserving earlier uncommitted work. If migration 0018 is applied later, reversing it removes stored rich campaign data and requires explicit owner approval and an appropriate backup.
