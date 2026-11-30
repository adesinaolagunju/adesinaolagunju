# 48 — Phase 30: Deployment preparation and staging

**Gate: PASS for local deployment preparation; BLOCKED for staging deploy/migration/smoke until the owner explicitly approves.**

No deploy, DNS change, provider resource creation, live email, credential rotation, production migration, or production-data change was performed. All values used in local checks were synthetic and non-secret; this report records environment variable **names** and synthetic values only where a command's exact text matters.

## Scope

Prepared the Django/Render and Next.js/Vercel staging path from the repository root, `backend/`, and `frontend/`:

- Render Blueprint with `rootDir: backend`, Gunicorn WSGI startup, static collection, health check, and `autoDeployTrigger: "off"`.
- Vercel project config rooted at `frontend`, `npm ci`, and a canonical-origin preflight before `npm run build`.
- Production static serving through WhiteNoise, pooler-safe hosted PostgreSQL options, and preview-only `noindex`/`private, no-store` controls.
- Staging runbook covering environment matrix, DNS/Resend/Cloudinary restrictions, migrations, backups, free-tier limits, rollback, and owner actions.
- CI production configuration validation using synthetic values.

Inherited uncommitted work from Phases 01–29 remains uncommitted. This phase changed only the files listed below and did not alter the existing dependency managers (`backend/requirements.txt`, `backend/requirements-dev.txt`, `frontend/package.json`, `frontend/package-lock.json` structure, and npm scripts except the new preflight script).

## Files changed

New:

- `render.yaml`
- `frontend/vercel.json`
- `docs/deployment-staging.md`

Modified:

- `backend/config/settings.py` — WhiteNoise middleware after `SecurityMiddleware`; `STATIC_URL='/static/'`; `STATIC_ROOT=BASE_DIR / 'staticfiles'`; compressed manifest staticfiles storage; hosted DB `prepare_threshold=0` alongside SSL and `CONN_MAX_AGE=0`.
- `backend/requirements.txt` — added `gunicorn>=23,<28` and `whitenoise>=6.11,<7`.
- `backend/tests/test_settings.py` — asserts hosted DB options `0 require 0 None` and local DB options `0 None None test_app`.
- `.gitignore` — ignores `backend/staticfiles/`.
- `frontend/next.config.ts` — rejects duplicated `NEXT_PUBLIC_` server-only names; detects `VERCEL_ENV=preview` or `PREVIEW_NOINDEX`; adds global preview noindex/private-cache headers.
- `frontend/app/robots.ts` — returns `Disallow: /` in preview mode.
- `frontend/package.json` — adds `preflight:canonical`.
- `frontend/.env.example` — documents public contact names, `PREVIEW_NOINDEX`, server-only boundary, and build-time cloud/canonical behavior.
- `docs/environment.md` — corrects stale BFF/provider wording and records pooler/static staging references.
- `.github/workflows/ci.yml` — adds a production `check --deploy` step with synthetic values. This file was already untracked before Phase 30; the Phase 30 edit is the added step only.

No UI component was changed. No UX screenshot was captured or needed.

## Migrations

- No migration was created, edited, applied, or rolled back.
- `backend/venv/bin/python backend/manage.py makemigrations --check --dry-run --noinput --settings=config.test_settings` → `No changes detected`.
- `backend/venv/bin/python backend/manage.py migrate --plan --settings=config.test_settings` → listed built-in and `core.0001`–`core.0025` operations only as a plan; nothing was applied.
- The staging procedure in `docs/deployment-staging.md` requires owner backup and explicit approval before `migrate` runs against a separate staging database.

## Dependencies

- `backend/requirements.txt` now declares `gunicorn>=23,<28` and `whitenoise>=6.11,<7`. Existing `backend/requirements-dev.txt` already includes `-r requirements.txt`.
- `backend/venv/bin/python -m pip install -r backend/requirements.txt` → existing packages satisfied; installed `gunicorn-27.0.1` and `whitenoise-6.12.0` into the local venv only.
- No `npm ci`, `npm install`, `npm audit fix`, lockfile regeneration, or dependency upgrade was run in Phase 30. The inherited `npm ci` advisory count from Phase 29 remains open.

## API and routes

No new API route was added. The deployment wiring references existing routes:

- `GET /api/v1/health/live` and `GET /api/v1/health/ready` (Django).
- `GET /api/health/live` and `GET /api/health/ready` (Next.js BFF proxy).
- `render.yaml` uses `/api/v1/health/ready` as `healthCheckPath`.
- `GET /robots.txt` now disallows all paths in preview mode.
- `npm run preflight:canonical` is a local script; it does not contact the domain.

## Environment variables (names only)

Backend/Render: `PYTHON_VERSION`, `DEBUG`, `SECRET_KEY`, `DATABASE_URL`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`, `TRUST_X_FORWARDED_PROTO`, `ADMIN_TOTP_ATTEMPT_LIMIT`, `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`, `NEWSLETTER_ENABLED`, `NEWSLETTER_CAMPAIGNS_ENABLED`, `NEWSLETTER_TEST_SEND_ENABLED`, `NEWSLETTER_TEST_RECIPIENTS`, `NEWSLETTER_SITE_URL`, `PUBLIC_SITE_URL`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

Frontend/Vercel: `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_AUTH_SECRET`, `ANALYTICS_INGEST_SECRET`, `NEWSLETTER_ENABLED`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `SITE_PROFILE_SLUG`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_WHATSAPP_NUMBER`, `PREVIEW_NOINDEX`, `VERCEL_ENV`.

`BACKEND_URL`, `INTERNAL_AUTH_SECRET`, `RESEND_API_KEY`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `ANALYTICS_INGEST_SECRET` must never be duplicated with a `NEXT_PUBLIC_` prefix.

## Test evidence

All commands ran locally. Provider endpoints, DNS, live email, and production databases were not contacted.

### Configuration and manifests

- `git diff --check` → no output, exit 0 (run at start and end).
- Render schema fetched from `https://render.com/schema/render.yaml.json` to `/tmp/opencode/render.schema.json`, then:
  `python3 -c "import json,yaml; from jsonschema import Draft202012Validator; s=json.load(open('/tmp/opencode/render.schema.json')); d=yaml.safe_load(open('render.yaml')); Draft202012Validator(s).validate(d)"` → no errors. The first validation attempt exposed two YAML 1.1 boolean coercions (`previews.generation` and `autoDeployTrigger`); both were quoted as `"off"` and revalidation passed.
- `python3 -c "import json; json.load(open('frontend/vercel.json'))"` → `frontend/vercel.json: JSON valid`.
- `python3 -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml'))"` → `ci.yml: YAML valid`.
- Vercel `$schema` retrieval from `https://openapi.vercel.sh/vercel.json` failed with DNS/transport errors via `curl` and `webfetch`; only JSON syntax was validated locally. No Vercel CLI/API validation was run.

### Backend

- `env ... backend/venv/bin/python backend/manage.py check --deploy` with synthetic production values (`DEBUG=False`, explicit hosts/origins, distinct synthetic 32+ character secrets, `DATABASE_URL=postgresql://placeholder:placeholder@127.0.0.1:5432/placeholder`, `TRUST_X_FORWARDED_PROTO=True`, `SECURE_HSTS_INCLUDE_SUBDOMAINS=True`, `ANALYTICS_ENABLED=False`) → exit 0. Expected warnings only: `security.W009` (synthetic key under 50 characters) and `security.W021` (`SECURE_HSTS_PRELOAD` not enabled).
- `manage.py check --settings=config.test_settings` → `System check identified no issues (0 silenced).`
- `manage.py makemigrations --check --dry-run --noinput --settings=config.test_settings` → `No changes detected`.
- `manage.py migrate --plan --settings=config.test_settings` → plan output only; no database applied.
- First `collectstatic` attempt failed with `ModuleNotFoundError: No module named 'whitenoise'` / `InvalidStorageError`, because the inherited venv lacked the newly declared package. After the requirements install above, the rerun produced `157 static files copied to '.../backend/staticfiles', 453 post-processed.` The output directory is ignored by `.gitignore`.
- `manage.py test tests --settings=config.test_settings --verbosity 1` → `Ran 209 tests in 33.682s`, `OK (skipped=4)`. The SQLite settings path intentionally skips more provider-specific checks than the Phase 29 PostgreSQL run (`OK (skipped=2)`).
- WSGI import check initially failed because the command used `backend/venv/bin/python` while the workdir was already `backend/` (`env: 'backend/venv/bin/python': No such file or directory`). Rerun as `venv/bin/python -c "from config.wsgi import application; print('wsgi import: ok')"` → `wsgi import: ok`.
- `gunicorn --check-config config.wsgi:application` → exit 0, no output.

### Frontend

- `npm run lint` → exit 0, no output.
- `npm run typecheck` → exit 0, no output.
- `npm run test:unit` → `Test Files 6 passed (6)`, `Tests 17 passed (17)`.
- Production build with synthetic loopback values, `CLOUDINARY_CLOUD_NAME=test-cloud`, and `PREVIEW_NOINDEX=1` → compiled successfully, TypeScript finished, `77/77` static pages generated, no errors.
- `frontend/.next/routes-manifest.json` inspection → one `/:path*` header rule containing `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: private, no-store`.
- Local `next start` on `127.0.0.1:14300` with preview mode → first readiness poll printed one non-fatal `curl: (7) Failed to connect` before the server came up; subsequent checks succeeded. `GET /robots.txt` returned `User-Agent: *` and `Disallow: /`; response headers included the preview noindex and private/no-store values. The server was terminated after the check.
- `env -u NEXT_PUBLIC_SITE_URL npm run preflight:canonical` → exit code `1` with `Canonical origin is missing or unsuitable for production; review NEXT_PUBLIC_SITE_URL.` This confirms the gate fails closed locally. The positive path was not run because no approved production domain was supplied.

### Checks not run

- No staging deploy, Render blueprint sync, Vercel project creation/build, DNS change, provider health check, or staging smoke test.
- No live canonical-origin preflight against an approved domain.
- No `npm run test:e2e`, Playwright browser run, or `backend/tests/integration_bff.py` BFF integration smoke in Phase 30.
- No disposable PostgreSQL test suite rerun; the full backend suite used `config.test_settings` SQLite isolation.
- No `npm ci`, audit, dependency upgrade, backup dump/restore against a hosted database, or live Resend/Cloudinary provider operation.
- No Vercel schema/CLI validation because the schema endpoint was unreachable.

## Security

- No real credential, token, connection string, or secret value is recorded in the repository or this report.
- The build now fails if a server-only name is exposed through `NEXT_PUBLIC_`.
- Preview deployments receive noindex and private/no-store headers; immutable hashed assets are not targeted for cache override, per installed Next.js guidance.
- Cloudinary remains restricted to the configured cloud under `res.cloudinary.com/.../image/upload/**`; API keys/secrets stay backend-only.
- `TRUST_X_FORWARDED_PROTO=True` is set in the Render blueprint because the staging service is expected to sit behind Render's TLS-terminating edge. Owner must verify the edge overwrites untrusted forwarded headers; the setting is unsafe on a directly exposed process.
- HSTS preload remains off; `check --deploy` warning `W021` is expected and is an owner decision.
- `ANALYTICS_ENABLED`, newsletter, campaigns, and test sends are disabled in the staging blueprint. No live email was sent.
- Shared/tagged cache invalidation remains disabled pending Phase 24B owner acceptance.
- Inherited advisory findings remain open: Phase 29 `npm ci` reported `7 vulnerabilities (5 moderate, 2 critical)`; no automatic fix was applied.
- Production security actions from Phase 27 (shared cache/edge rate limits, secret rotation policy, TOTP enrollment, CSP review) remain owner responsibilities.

## Manual owner actions

1. Supply every `sync: false` Render value and every Vercel value privately from the names above; keep three independent signing/internal secrets of at least 32 characters.
2. Set Vercel Root Directory to `frontend`, framework Next.js, Node `22.x`, install `npm ci`, and build `npm run preflight:canonical && npm run build`. Enable Vercel system variables if automatic preview detection is required; otherwise set `PREVIEW_NOINDEX` on preview projects.
3. Use a separate staging PostgreSQL project/database user, never production. Confirm Supabase pooler/SSL settings and current free-plan pause behavior.
4. Verify Render overwrites `X-Forwarded-Proto`, then sync the blueprint only when secrets are already available to the build step. Keep `autoDeployTrigger: "off"`.
5. Approve and supply the canonical HTTPS origin; configure DNS/TLS only with explicit approval. Review article `canonical_url` overrides before indexing. No canonical-host redirect rules are included.
6. Verify the Resend domain/sender and Cloudinary delivery restrictions; leave staging email disabled until separately approved.
7. Back up the staging target, review `migrate --plan`, and approve `migrate` on staging before any deploy. Follow `docs/backup-restore.md` and `docs/deployment-staging.md`.
8. Approve the staging smoke test; check liveness/readiness, BFF health proxy, public reads, and a disposable admin session using isolated data only.
9. Decide HSTS preload, shared-cache rollout, edge/WAF rate limits, and production activation of newsletter/analytics. Do not enable shared caching until Phase 24B is accepted.
10. Keep inherited gates open until their owners close them: Phase 24B durable signed invalidation/shared-cache readiness, Phase 25 import/editorial approval lifecycle, Phase 27 owner security actions, and Phase 28 non-certification limits.

## Limitations

- This is preparation only. No staging availability, deploy pipeline, DNS propagation, real TLS behavior, provider health check, or restored database was verified.
- Render free instances have documented limitations and are not for production; free instances can sleep. Supabase free projects can pause after seven days of sufficiently low activity; owner must verify current terms.
- Supabase pooler compatibility is prepared through `sslmode=require`, `prepare_threshold=0`, and `CONN_MAX_AGE=0`, but no hosted pooler connection was exercised.
- Vercel config was checked only for JSON syntax; its remote schema was unreachable from this environment.
- The canonical preflight positive path requires an approved HTTPS origin and was intentionally not tested against a loopback or invented domain.
- Phase 29 Playwright E2E and BFF integration smoke were not rerun after these config changes; lint, typecheck, unit tests, production build, localStorage header inspection, and full Django suite passed locally.
- No claim is made about inbox placement, third-party script behavior, real CSP enforcement at the edge, or search-engine indexing.

## Rollback

- Application-only: revert Vercel to the previous successful deployment and redeploy the prior reviewed Render commit; static assets are rebuilt from source.
- Schema: Django has no implicit safe reverse. Restore the pre-migration dump into a new database, verify it, and switch the service to it. Never overwrite a live database in place.
- Do not rotate `SECRET_KEY`, `JWT_SIGNING_KEY`, or `INTERNAL_AUTH_SECRET` during rollback without an owner plan; sessions are invalidated and stored TOTP secrets may become unreadable.
- DNS, canonical origin, HSTS preload, and provider-account changes require separate owner-approved rollback.

## Final gate

**PASS** — local Phase 30 preparation, config validation, static collection, backend checks/tests, frontend lint/typecheck/unit tests, production build, and preview-control inspection completed with synthetic data.

**BLOCKED** — staging deploy, migration, and smoke test remain blocked pending explicit owner approval, supplied private configuration, an approved canonical origin, and a separate staging database. No production deployment is authorized by this phase.
