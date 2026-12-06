# Deployment preparation and staging runbook

**Status: prepared, not deployed.** This document records the Phase 30 hand-off for Render (Django API) and Vercel (Next.js BFF). No provider project, DNS record, migration, credential, email, production row, or live deployment was created or changed by the implementation. Any staging smoke test, production deploy, migration, DNS change, or credential rotation requires explicit owner approval.

## Prepared topology

- `render.yaml` is a Render Blueprint for a staging web service with `rootDir: backend`, `autoDeployTrigger: "off"`, a Python build/install step, static collection, and `gunicorn` on the WSGI application. It does not create a resource until the owner syncs it.
- `frontend/vercel.json` declares the Next.js framework, `npm ci`, and a build command that runs the canonical-origin preflight before `npm run build`. Vercel does not use a monorepo root setting from this file; the owner must set **Root Directory = `frontend`** in project settings.
- `config.settings` adds WhiteNoise after Django's security middleware, `STATIC_ROOT` under the ignored `backend/staticfiles/` path, compressed manifest static storage, `CONN_MAX_AGE=0`, hosted-DB `sslmode=require`, and `prepare_threshold=0` for Supabase transaction pooler compatibility.
- `frontend/next.config.ts` validates server-only variable names, honours `VERCEL_ENV=preview` or `PREVIEW_NOINDEX` for global noindex/private-cache headers, and keeps Cloudinary remote images limited to the configured cloud upload path.
- Health endpoints are `GET /api/v1/health/live`, `GET /api/v1/health/ready`, and the BFF equivalents `GET /api/health/live` and `GET /api/health/ready`. Readiness checks the database and may intentionally return 503 when dependencies are unavailable.

## Environment matrix

Values are supplied privately in the provider dashboards or secret manager. Only names belong in this document, the repository, CI output, and reports.

### Render staging service

| Name | Purpose / constraint |
| --- | --- |
| `PYTHON_VERSION` | Runtime pin used by the blueprint. |
| `DEBUG` | Must be `False` outside local development. |
| `SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET` | Three independent values of at least 32 characters; `check --deploy` rejects short or reused values. |
| `DATABASE_URL` | Separate staging PostgreSQL URL, never the production database. Hosted hosts require SSL; pooler mode requires no persistent connections and no auto-prepared statements. |
| `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS` | Exact staging API host and exact HTTPS frontend origin; wildcards are rejected in production. |
| `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD` | One-year minimum, subdomains owner-decided, preload off unless explicitly approved. |
| `TRUST_X_FORWARDED_PROTO` | Enable only when the edge overwrites `X-Forwarded-Proto`; the Render blueprint sets it on for its TLS-terminating proxy. Owner must confirm the deployed topology. |
| `ADMIN_TOTP_ATTEMPT_LIMIT` | Bounds second-factor attempts. |
| `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET` | Staging blueprint disables analytics; if enabled, both tiers need the same private ingest secret. |
| `PUBLIC_SITE_URL` | Canonical HTTPS metadata; set only to approved staging or production values as applicable. |
| `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL` | Provider and mailbox configuration; supply privately and only when the corresponding feature is approved for staging. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloud identity and private credentials; no secret may be placed in a `NEXT_PUBLIC_` name. |

### Vercel project

| Name | Purpose / constraint |
| --- | --- |
| `BACKEND_URL` | Server-only staging Django origin. Never use a `NEXT_PUBLIC_` prefix. |
| `NEXT_PUBLIC_SITE_URL` | Approved canonical HTTPS origin, inlined at build time; the preflight rejects loopback and fixture domains. |
| `INTERNAL_AUTH_SECRET`, `ANALYTICS_INGEST_SECRET` | Server-only shared secrets matching the backend configuration. |
| `STUDIO_UPSTREAM_TIMEOUT_MS` | Optional server-only Studio proxy budget in milliseconds, bounded 1000–120000; default 30000. Raise it only when Django saves are legitimately slower than the default; it does not bypass CSRF, auth, validation or revision checks. |
| `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME` | `CLOUDINARY_CLOUD_NAME` is the build-time source of truth; `next.config.ts` injects the public cloud name. No API key or secret belongs in the frontend. It is required for images: when missing, `safeMediaUrl()` drops every image URL and `next/image` rejects the host (optimizer `400`). Set it before building and redeploy after changing it. |
| `SITE_PROFILE_SLUG`, `PUBLIC_CONTACT_EMAIL (deprecated fallback; prefer Studio site settings)`, `PUBLIC_WHATSAPP_NUMBER (deprecated fallback; prefer Studio site settings)` | Approved published profile and contact display values. `SITE_PROFILE_SLUG` is required for the navigation, `/about` and `/profile`; when it is missing the shell falls back to a neutral Home wordmark and those pages report unavailable. It must exactly match the published `SiteProfile.slug`. |
| `PREVIEW_NOINDEX` | Optional explicit fallback when Vercel system variables are disabled; `VERCEL_ENV=preview` is honoured when system variables are enabled. |
| `VERCEL_ENV` | System variable; enable access in Vercel project settings for automatic preview detection. |

`next.config.ts` fails the build if a server-only name is duplicated with a `NEXT_PUBLIC_` prefix. Public values are frozen into the browser bundle at build time; set build and runtime environments consistently.

## Provider and owner restrictions

1. **Render.** The blueprint uses a free web service for staging only. Render's free docs state that free instances have important limitations and are not for production applications; cold starts and sleep/availability limits are expected. Keep `autoDeployTrigger: "off"` until the owner approves deployment. Populate every `sync: false` value before syncing the blueprint, because the build-time `collectstatic` command loads production settings.
2. **Supabase.** Use a separate staging project or database/user, never the production database. Transaction pooler connections use SSL and do not support auto-prepared statements; the prepared settings use `sslmode=require`, `prepare_threshold=0`, and `CONN_MAX_AGE=0`. Supabase free projects pause after seven days of sufficiently low activity, so staging availability is not guaranteed; verify current plan behaviour before relying on it.
3. **Vercel.** Root Directory must be `frontend`, framework Next.js, install command `npm ci`, and build command `npm run preflight:canonical && npm run build`. Node `22.x` is the verified local/CI version. Do not configure static export or a static-only output: BFF routes, Server Components, and Cache Components require the Node server. Preview deployments inherit global `noindex, nofollow, noarchive` and `private, no-store` headers when preview mode is detected; immutable hashed assets are excluded from override attempts by Next.js.
4. **DNS/HTTPS.** Do not create, alter, or transfer DNS, submit sitemaps, or request indexing without approval. The canonical origin must be an approved HTTPS origin; no canonical-host redirect rules are added by this phase, and HSTS preload remains off.
5. **Resend.** Domain authentication and sender verification are owner actions. Contact delivery remains disabled in the staging blueprint. No live email was sent; a provider `accepted` status is not proof of inbox delivery.
6. **Cloudinary.** Only `https://res.cloudinary.com/<configured-cloud>/image/upload/**` is allowed by `next/image` remote patterns, CSP image/media sources, and client/server URL filters. Private assets must stay private; authenticated delivery restrictions and upload limits must be verified in the Cloudinary account. Do not place Cloudinary API keys or secrets in frontend variables or reports.
7. **Shared caching.** Shared/tagged cache invalidation remains disabled until the Phase 24B owner acceptance is complete. Phase 29 publication-freshness tests do not prove shared-cache invalidation.

## Staging release and migration procedure

Run only after the owner identifies the disposable target, supplies secrets privately, and approves the release.

1. Back up the intended staging database and record `showmigrations core`, following `docs/backup-restore.md`. Never point a backup, test, or restore command at production.
2. Configure Render and Vercel environment values from the matrix above; confirm hosts, CSRF origin, canonical origin, and forwarded-proto topology agree.
3. Run local/CI configuration checks: `manage.py check`, `manage.py makemigrations --check --dry-run --noinput`, production `manage.py check --deploy`, and `manage.py migrate --plan`.
4. Apply `manage.py migrate` to the **staging** database only after reviewing the plan and backup. Retention commands (`apply_analytics_retention`) are manual, opt-in actions and are never automatic.
5. Deploy backend and frontend only after approval. Keep both provider services on isolated/staging data.
6. Smoke-test liveness, readiness, the BFF health proxy, public reads, and a disposable admin session. Stop and report any non-2xx readiness result; do not treat an intentional 503 as success.
7. Record exact commands, exit codes, and observed status codes in the phase report. Do not use production data, live email, or invented content as production proof.

## Build guard and generated API types (phase 5b)

- **Build guard.** `npm run build` runs `prebuild` (`frontend/scripts/wait-for-backend.mjs`). It polls `${PUBLIC_BACKEND_URL or BACKEND_URL}/api/v1/health/ready` every 5 s for up to 120 s. A 200 lets the build continue. Anything else fails the build with "Backend did not wake up; refusing to build a non-static site. Set SKIP_BACKEND_WAIT=1 to override." Vercel then keeps the previous deployment live.
- **Overrides.** `SKIP_BACKEND_WAIT=1` skips the wait. CI sets it on the build step because CI has no backend at build time; the Playwright run starts its own fixture after the build. Do not set it for a production or staging deployment.
- **Generated API types.** `lib/schema.generated.ts` is generated from the backend schema: `npm run gen:api` runs `manage.py spectacular --validate` and then `openapi-typescript`. It needs the backend environment (the same settings as the backend tests) and `BACKEND_PYTHON` if the interpreter is not `python3`. `npm run gen:api:check` fails when the committed file is out of date; CI runs it. Do not hand-edit the file.
- **E2E fixture.** Playwright always starts a fresh fixture backend (`reuseExistingServer` is off for it) and resets it in global setup. A fixture left running from an earlier session makes the run fail to start; stop it first.

## Local validation commands

From the repository root, with synthetic values and no provider connection:

```sh
git diff --check
python3 -c "import json,yaml; from jsonschema import Draft202012Validator; s=json.load(open('/tmp/opencode/render.schema.json')); d=yaml.safe_load(open('render.yaml')); Draft202012Validator(s).validate(d)"
python3 -c "import json; json.load(open('frontend/vercel.json'))"
backend/venv/bin/python backend/manage.py check --settings=config.test_settings
backend/venv/bin/python backend/manage.py makemigrations --check --dry-run --noinput --settings=config.test_settings
backend/venv/bin/python backend/manage.py migrate --plan --settings=config.test_settings
```

Run `npm run lint`, `npm run typecheck`, `npm run test:unit`, and `npm run build` from `frontend/` with the existing synthetic loopback values. Do **not** run `npm run preflight:canonical` against loopback; its negative result is expected locally and the positive path is an owner deployment gate using the approved HTTPS origin.

## Rollback

- Revert Vercel to the previous successful deployment or redeploy the prior reviewed commit; no DNS change is needed for an application-only rollback.
- Redeploy the previous Render commit with the existing prepared environment. Static files are regenerated by the build step.
- Django migrations have no implicit safe reverse. If a schema change must be undone, restore the pre-migration dump into a **new** database, verify it, and switch the service to that database; never overwrite a live database in place.
- Do not rotate `SECRET_KEY`, `JWT_SIGNING_KEY`, or `INTERNAL_AUTH_SECRET` during rollback without an owner-approved plan: sessions are invalidated and stored TOTP secrets can become unreadable.
- Any DNS, canonical-origin, HSTS preload, or provider-account rollback also requires owner approval.

## Residual limitations

No staging deploy, migration, DNS change, live email, production-data operation, or staging smoke test was performed. Free-tier sleep, Supabase free-project pausing, provider-side availability, shared-cache invalidation, real CSP/edge behaviour, and inbox placement remain unverified owner responsibilities. After staging acceptance, follow `docs/production-launch.md` for the owner-gated production launch and indexing checklist.
