# 49 — Phase 31: Production launch and indexing

**Gate: PASS for local launch preparation; BLOCKED for live launch, production indexing and owner-gated smoke checks until the owner deploys and explicitly authorizes verification.**

No deploy, DNS/TLS change, provider resource change, credential rotation, live email, production migration, production-data change, search-console submission or live URL check was performed. No owner-approved production domain was supplied, so no actual production URL or live status can be reported. All values used below were synthetic and non-secret; environment variables are reported by **name** only, except for synthetic loopback values that prove fail-closed behavior.

## Scope

Prepared the production launch and indexing hand-off across the repository root, `backend/` and `frontend/`:

- New owner runbook covering backups/migrations/rollback, owner-created superuser, credential rotation, approved content, contact delivery, media access, monitoring, live verification, Search Console, Bing Webmaster Tools, IndexNow, social backlinks and indexing requests.
- New read-only launch verification script that refuses loopback/fixture origins and checks canonical redirects, HTTPS/security headers, robots, sitemap index plus four children, RSS/JSON feeds, representative public HTML, metadata/JSON-LD, bounded public links and `/admin` sign-in headers.
- Existing deployment and SEO documentation now links to the launch runbook.
- No application route, content model, dependency or dependency-manager change was made.

Inherited uncommitted work from Phases 01–30 remains uncommitted. This phase changed only the files listed below.

## Files changed

New:

- `docs/production-launch.md` — owner launch/indexing runbook.
- `frontend/scripts/verify-production-launch.mjs` — read-only, owner-gated live smoke script.
- `report/49-phase-31-production-launch-and-indexing.md` (this report).

Modified:

- `frontend/package.json` — added `verify:launch`: `node scripts/verify-production-launch.mjs`. `package-lock.json` was not changed because no dependency was added or removed.
- `docs/seo-production.md` — added a link to the Phase 31 launch/indexing runbook.
- `docs/deployment-staging.md` — added a link from the staging residual-limitations section to the Phase 31 runbook.

No UI component was changed. No UX screenshot was captured or needed; mobile layout and public-link checks remain owner-performed live actions.

## Migrations

- No migration was created, edited, applied or rolled back.
- `manage.py makemigrations --check --dry-run --noinput --settings=config.test_settings` → `No changes detected`.
- `manage.py migrate --plan --settings=config.test_settings` → plan output only through `core.0025_phase27_security_recovery` and `sessions.0001_initial`; nothing was applied.
- No PostgreSQL, staging or production database was contacted. `backend/db.sqlite3` was not opened or modified.

## Dependencies

- No backend or frontend dependency version changed. `backend/requirements.txt`, `backend/requirements-dev.txt` and `frontend/package-lock.json` were untouched.
- No `npm ci`, `npm install`, `npm audit fix`, lockfile regeneration or Python package install was run in Phase 31.
- Inherited advisory from Phase 29 remains open: `npm ci` reported `7 vulnerabilities (5 moderate, 2 critical)`; no automatic fix was applied.

## API and routes

No new API route or status-code contract was added. The new script reads only existing routes:

- Django: `GET /api/v1/health/live`, `GET /api/v1/health/ready`.
- Next.js BFF: `GET /api/health/live`, `GET /api/health/ready`.
- Crawler/discovery: `GET /robots.txt`, `GET /sitemap.xml`, `GET /sitemaps/pages.xml`, `GET /sitemaps/articles.xml`, `GET /sitemaps/projects.xml`, `GET /sitemaps/gallery.xml`, `GET /feed.xml`, `GET /feed.json`.
- Public HTML: `/` by default, or paths supplied through `LAUNCH_PUBLIC_PATHS`.
- Admin: `GET /admin` only; the script does not submit credentials.
- `npm run verify:launch` is a local script; it makes read-only GET requests only after an owner-supplied HTTPS origin is accepted.

## Environment variables (names only)

Backend/Render: `SECRET_KEY`, `DATABASE_URL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`, `TRUST_X_FORWARDED_PROTO`, `ADMIN_TOTP_ATTEMPT_LIMIT`, `PUBLIC_SITE_URL`, `NEWSLETTER_SITE_URL`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `NEWSLETTER_ENABLED`, `NEWSLETTER_CAMPAIGNS_ENABLED`, `NEWSLETTER_TEST_SEND_ENABLED`, `NEWSLETTER_TEST_RECIPIENTS`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`.

Frontend/Vercel: `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_AUTH_SECRET`, `ANALYTICS_INGEST_SECRET`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_WHATSAPP_NUMBER`, `NEWSLETTER_ENABLED`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `PREVIEW_NOINDEX`, `VERCEL_ENV`.

Launch verification input names: `LAUNCH_SITE_ORIGIN`, `LAUNCH_ALTERNATE_ORIGINS`, `LAUNCH_PUBLIC_PATHS`, `LAUNCH_ADMIN_PATH`, `LAUNCH_CHECK_LINKS`, `LAUNCH_TIMEOUT_MS`.

`SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `RESEND_API_KEY`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ANALYTICS_INGEST_SECRET` and `BACKEND_URL` must never use a `NEXT_PUBLIC_` prefix.

## Test evidence

All commands ran locally with synthetic values. No provider endpoint, DNS resolver for a real domain, search engine, live email provider or production database was contacted.

### New script validation

```text
cd frontend
node --check scripts/verify-production-launch.mjs
verify-production-launch.mjs: syntax valid

env -u LAUNCH_SITE_ORIGIN node scripts/verify-production-launch.mjs
[FAIL] LAUNCH_SITE_ORIGIN is required; set it only to the owner-approved canonical HTTPS origin.
exit_code=1

LAUNCH_SITE_ORIGIN=http://127.0.0.1:3000 node scripts/verify-production-launch.mjs
[FAIL] LAUNCH_SITE_ORIGIN is missing or unsuitable for a production launch check.
exit_code=1

env -u LAUNCH_SITE_ORIGIN npm run verify:launch
> frontend@0.1.0 verify:launch
> node scripts/verify-production-launch.mjs
[FAIL] LAUNCH_SITE_ORIGIN is required; set it only to the owner-approved canonical HTTPS origin.
exit_code=1
```

These negative checks prove the script fails closed and does not silently test loopback or fixture domains. The positive path was intentionally not run.

### Backend

From `backend/`, with `DATABASE_URL` unset and `SECRET_KEY=phase31-synthetic-secret-key-long-enough`:

```text
env -u DATABASE_URL PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=phase31-synthetic-secret-key-long-enough \
  venv/bin/python manage.py check --settings=config.test_settings
System check identified no issues (0 silenced).

env -u DATABASE_URL PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=phase31-synthetic-secret-key-long-enough \
  venv/bin/python manage.py makemigrations --check --dry-run --noinput --settings=config.test_settings
No changes detected

env -u DATABASE_URL PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=phase31-synthetic-secret-key-long-enough \
  venv/bin/python manage.py migrate --plan --settings=config.test_settings
Planned operations: ... core.0001_initial ... core.0025_phase27_security_recovery ... sessions.0001_initial

env -u DATABASE_URL PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=phase31-synthetic-secret-key-long-enough \
  venv/bin/python manage.py test tests --settings=config.test_settings --verbosity 1
Ran 209 tests in 17.697s
OK (skipped=4)
Found 209 test(s).
System check identified no issues (0 silenced).
Destroying test database for alias 'default'...
```

Production configuration was also checked with synthetic placeholders only:

```text
env PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=<synthetic> DATABASE_URL=<placeholder-loopback-postgresql-url> DEBUG=False \
  ALLOWED_HOSTS=<synthetic-host> CSRF_TRUSTED_ORIGINS=<synthetic-https-origin> \
  JWT_SIGNING_KEY=<synthetic> INTERNAL_AUTH_SECRET=<synthetic> \
  TRUST_X_FORWARDED_PROTO=True SECURE_HSTS_INCLUDE_SUBDOMAINS=True ANALYTICS_ENABLED=False \
  venv/bin/python manage.py check --deploy
System check identified 2 issues (0 silenced).
WARNINGS:
?: (security.W009) Your SECRET_KEY has less than 50 characters, less than 5 unique characters, or it's prefixed with 'django-insecure-' indicating that it was generated automatically by Django.
?: (security.W021) You have not set the SECURE_HSTS_PRELOAD setting to True. Without this, your site cannot be submitted to the browser preload list.
```

`W009` is expected from the short synthetic key; `W021` is an owner decision. No real host, database or credential was used.

### Frontend

From `frontend/`:

```text
npm run lint
(no output, exit 0)

npm run typecheck
(no output, exit 0)

npm run test:unit
Test Files  6 passed (6)
Tests       17 passed (17)
Duration    5.36s

env BACKEND_URL=http://127.0.0.1:14201 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:14200 \
  INTERNAL_AUTH_SECRET=<synthetic> SITE_PROFILE_SLUG=fixture CLOUDINARY_CLOUD_NAME=test-cloud \
  NEWSLETTER_ENABLED=true NEWSLETTER_PRIVACY_URL=https://example.test/privacy \
  NEWSLETTER_PRIVACY_POLICY_VERSION=2026-01 NEWSLETTER_SENDER_NAME=Fixture \
  NEWSLETTER_MAILING_ADDRESS=Fixture PREVIEW_NOINDEX=1 npm run build
✓ Compiled successfully in 50s
✓ Finished TypeScript in 13.7s
✓ Generating static pages using 3 workers (77/77) in 3.4s
```

The production build used preview mode locally; it is evidence that the build still succeeds, not evidence that production indexing headers were deployed.

### Repository hygiene

```text
git diff --check
(no output, exit 0)
```

### Failure encountered and resolved

The first four backend commands were run without `SECRET_KEY` and failed before settings loaded with `django.core.exceptions.ImproperlyConfigured: SECRET_KEY is required.` They were rerun with a synthetic 39-character key and passed as shown above. No source change was needed.

### Checks not run

- No positive `npm run verify:launch` against a real HTTPS origin; no live URLs or status codes were recorded because no deployment was authorized.
- No positive `npm run preflight:canonical`; it requires an owner-approved HTTPS origin. Its loopback/fixture rejection is already documented in report 48.
- No Render/Vercel deploy, staging smoke test, DNS propagation check, TLS handshake check, provider health check, hosted PostgreSQL restore, Cloudinary upload or live Resend delivery.
- No Google Search Console, Bing Webmaster Tools or IndexNow verification/submission, and no social profile update.
- No `npm run test:e2e`, BFF integration smoke, `verify-seo-html.mjs` or `verify-discovery.py` rerun in Phase 31.
- No `npm ci`, dependency upgrade, audit fix, credential rotation, superuser creation, retention/cleanup command or destructive provider operation.
- No field Core Web Vitals, real-device/screen-reader certification, production load test or search-ranking observation.

## Security considerations

- The new script is read-only: GET requests only, no authentication, no mutation, no email and no secrets. It rejects missing, non-HTTPS, credential-bearing, path/query-bearing, loopback and common fixture origins before making any request.
- Public-link crawling is opt-in via `LAUNCH_CHECK_LINKS` and bounded to 25 same-origin paths.
- `robots.txt` directives are advisory, not authorization. Admin/API/private routes keep `noindex`, `noarchive` and `private, no-store` headers.
- Shared/tagged cache invalidation remains disabled until Phase 24B owner acceptance. No cache rollout was enabled here.
- Cloudinary remains restricted to the configured cloud; API key/secret and Resend credentials stay backend-only.
- `TRUST_X_FORWARDED_PROTO=True` in the Render blueprint is safe only behind an edge that overwrites untrusted forwarded headers; owner must confirm the deployed topology.
- HSTS preload remains off. TOTP enrollment, shared cache/edge rate limits, CSP review, backup rehearsal and independent secrets remain Phase 27 owner actions.
- No AI indexing, AI citation, search ranking, rich-result eligibility, crawler compliance or inbox delivery is promised.

## Manual owner actions

1. Complete the staging release and smoke approval from Phase 30, then deploy the reviewed commit to production.
2. Back up and verify the production database, review `migrate --plan`, and approve `migrate` only against the explicitly identified production target.
3. Create the single superuser manually with Django's built-in command after confirming the target; enroll TOTP and store recovery codes offline. Do not rotate signing/internal secrets without a coordinated session/TOTP plan.
4. Supply all private environment values from the matrix above; keep three independent 32+ character secrets, exact hosts/CSRF origins, canonical origins and provider credentials private.
5. Verify DNS/TLS and apex/`www`/HTTP-to-HTTPS canonical redirects at the edge. The application contains no canonical-host redirect rules.
6. Confirm only approved published content is live. Review `noindex`, canonical overrides, confidential flags, consent, private media, import drafts and scheduled publication times.
7. Verify Resend domain/sender/receiver and Cloudinary restrictions. Send any live contact/newsletter test only with explicit approval and approved data; provider acceptance is not inbox proof.
8. Run `npm run preflight:canonical` with the approved origin, then `LAUNCH_SITE_ORIGIN=<approved-origin> npm run verify:launch`; record exact URLs, status codes and timestamps.
9. Manually inspect raw HTML metadata, JSON-LD, the four sitemap children, feeds, public links and mobile layouts at 360/390/768/1024/1440 px. Sign in at `/admin` and verify TOTP/revocation if enabled.
10. Verify Google Search Console domain property and sitemap submission, Bing Webmaster Tools verification and submission, IndexNow only if the owner provisions an approved key file and provider support, social profile backlinks to canonical URLs, and indexing requests where available.
11. Decide the training-crawler policy for `GPTBot`, `ClaudeBot` and `Google-Extended`; the current wildcard policy is not evidence of an owner decision.
12. Keep inherited gates open until their owners close them: Phase 15/16 functional gaps, Phase 24B shared-cache invalidation, Phase 25 import/editorial approval, Phase 27 security actions, Phase 28 non-certification limits, Phase 29 advisories and Phase 30 staging approval.

## Known limitations

- This is preparation only. No live launch, indexing request, deploy, DNS change or smoke test occurred.
- Canonical redirects, real HTTPS behavior, provider health, restored backups, inbox placement, real Cloudinary delivery and production migration state remain unverified.
- The sitemap page segment does not fully enumerate all identity/taxonomy pages; feeds and curated knowledge are capped at 100 articles or entries, and discovery is capped at 5,000 records per type.
- No approved default social image is implemented; Open Graph/Twitter images appear only where approved public-ready media exists.
- The launch script is a bounded smoke check, not a full crawler, schema.org semantic validator, WAF test, load test, browser rendering test or accessibility certification.
- No claim is made about AI indexing, search ranking, WCAG certification or field Core Web Vitals.

## Rollback

- Application-only: revert Vercel to the previous successful deployment and redeploy the prior reviewed Render commit. No DNS change is needed for this rollback.
- Schema: Django has no implicit safe reverse. Restore the pre-launch dump into a **new** database, verify it, and switch traffic only after verification; never overwrite a live database in place.
- Do not rotate `SECRET_KEY`, `JWT_SIGNING_KEY` or `INTERNAL_AUTH_SECRET` during rollback without an owner plan; sessions are invalidated and stored TOTP secrets can become unreadable.
- DNS, canonical origin, HSTS preload, search-console properties and provider-account changes require separate owner-approved rollback.

## Final gate

**PASS** — local Phase 31 preparation, new-script syntax/fail-closed checks, Django system check, migration consistency, isolated full backend suite (`209` tests, `4` skips), production configuration validation with synthetic values, frontend lint, TypeScript check, `17/17` unit tests, production build (`77/77` pages) and `git diff --check` completed.

**BLOCKED** — live launch checks, production indexing requests and owner-gated smoke tests remain blocked pending an actual authorized deployment, an approved canonical HTTPS origin, private configuration, a separate identified production database and explicit owner approval. This phase does not authorize deployment or production-data changes.
