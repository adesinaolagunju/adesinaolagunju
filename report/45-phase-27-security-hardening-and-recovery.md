# Phase 27 — Security hardening and recovery

**Status: COMPLETED WITH WARNINGS. Gate: PASS for Phase 27.** Security hardening, optional TOTP, hashed recovery codes, revocable session management, a consolidated BFF allowlist, private admin headers/CSP, and backup/recovery documentation are implemented and verified with isolated data. No production data, secrets, deployments, or live emails were used. Residual owner actions and inherited incomplete phases are documented below and are not claimed complete by this gate.

## Scope

- Backend: deploy-only security checks, cookie/HTTPS/HSTS/referrer/framing settings, encrypted TOTP enrollment, hashed one-time recovery codes, bounded second-factor attempts, session revocation, and read-only media reconciliation.
- Frontend: same-origin security BFF, consolidated Studio proxy allowlist, optional second-factor login field, Security and recovery page, generic admin error boundary, noindex admin metadata/headers, CSP/security headers, and production HTTPS URL validation.
- Documentation: authentication, API, environment, Studio, security/recovery, and backup/restore runbook updates.
- Verification: negative auth/security tests, real Django + BFF 2FA integration, BFF allowlist/CSRF/timeout integration, dependency audits, deploy checks, migration consistency, isolated restore drill, media dry-run, lint/typecheck/build, OpenAPI validation, browser storage scan, and responsive UI evidence.
- No public signup, password reset, external analytics/provider, live email, production migration, or deploy was added or performed.

## Files changed or added

### Backend

- `backend/config/settings.py`: secure cookie flags, nosniff, same-origin referrer, `DENY` framing, HTTPS redirect, HSTS defaults, opt-in forwarded-proto trust, bounded `ADMIN_TOTP_ATTEMPT_LIMIT`.
- `backend/config/test_settings.py`: opt-in `ISOLATED_DB_PATH` restricted to `/tmp/opencode` `.sqlite3` files.
- `backend/core/checks.py` (new): deploy-only errors/warnings for secrets, hosts, CSRF origins, cookies, HTTPS, HSTS, proxy trust, and analytics secret configuration.
- `backend/core/totp.py` (new): encrypted TOTP secret storage, current/previous-step verification with replay guard, normalized one-time recovery codes, and salted password hashing.
- `backend/core/auth_views.py`: second-factor login step, security overview, single-session revocation, TOTP setup/enable/disable/recovery-code regeneration, and rate budgeting.
- `backend/core/models.py`: `AdminTwoFactor`, `AdminRecoveryCode`, and an `AdminSession` lookup index.
- `backend/core/urls.py`: registered the new admin auth routes.
- `backend/core/migrations/0025_phase27_security_recovery.py` (new): schema-only migration for the two-factor/recovery tables and session index.
- `backend/core/management/commands/reconcile_media.py` (new): read-only database/provider drift report; never deletes or mutates records.
- `backend/.env.example`: documented security/HSTS/proxy/TOTP environment variable names.
- `backend/requirements.txt`: added `cryptography>=50,<51`; upgraded `Pillow` to `>=13,<14` after advisory review.
- `backend/tests/test_security.py` (new): focused negative security and deployment-check tests.
- `backend/tests/integration_auth.py`: added real BFF second-factor challenge, code forwarding, invalid-code, security-action validation, and logout coverage.
- `backend/tests/restore_drill.py` (new): disposable dump/load recovery drill.

### Frontend

- `frontend/lib/studio-allowlist.ts` (new): single source of truth for Studio collection/detail proxy targets.
- `frontend/app/api/studio/[resource]/route.ts` and `frontend/app/api/studio/[resource]/[id]/route.ts`: use the consolidated allowlist; IDs and query values remain bounded.
- `frontend/app/api/admin/[action]/route.ts`: fixed action allowlist, bounded login payload, optional second-factor `code` forwarding, and zero-age cookie clearing on logout.
- `frontend/app/api/admin/security/route.ts` (new): validated `GET` state and five fixed `POST` actions with allowlisted response fields and generic failures.
- `frontend/lib/admin-auth.ts`: added security routes, `GET` handling, and high-priority cookie option.
- `frontend/app/(admin)/admin/page.tsx`: optional authenticator/recovery-code field and explicit no-signup/no-reset notice.
- `frontend/app/(admin)/admin/(studio)/security/page.tsx` and `frontend/components/admin/security-panel.tsx` (new): TOTP enrollment, one-time code display, enable/disable, session list, single revoke, and revoke-all.
- `frontend/components/admin/studio-shell.tsx`: Security and recovery navigation link.
- `frontend/app/(admin)/admin/layout.tsx`: `robots: { index: false, follow: false, nocache: true }`.
- `frontend/app/(admin)/admin/error.tsx` (new): fixed-message error boundary that never renders `error.message` or `error.digest`.
- `frontend/next.config.ts`: static CSP, security headers, private/admin/API noindex and no-store headers, and production HTTPS URL validation.
- `frontend/scripts/capture-security.mjs` (new): isolated headless-browser smoke test and screenshot capture.
- `report/assets/phase-27/*.png` (new): isolated UI evidence.

### Documentation and report

- `docs/admin-auth.md`, `docs/api.md`, `docs/environment.md`, `docs/admin-studio.md`: updated flows, routes, settings, and limitations.
- `docs/security-recovery.md` and `docs/backup-restore.md` (new): risk review, owner actions, deploy checks, backup/restore runbook, and read-only reconciliation procedure.
- `report/45-phase-27-security-hardening-and-recovery.md` (this report).

## Migration and dependencies

- New migration: `core/0025_phase27_security_recovery.py`. It creates `AdminTwoFactor` and `AdminRecoveryCode`, adds an `AdminSession` index, and contains no data migration. It was verified for consistency but **not applied to production or `backend/db.sqlite3`**.
- Python: `cryptography>=50,<51` was added for Fernet/HKDF secret encryption; `Pillow` was raised from `>=12.3,<13` to `>=13,<14` after the dependency audit found advisories in the installed 12.3.0 release. Both fixed releases install cleanly on the project's Python 3.14 environment.
- Frontend: no npm dependency was added or changed.
- Environment variable **names** only (no values): `SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `DATABASE_URL`, `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`, `TRUST_X_FORWARDED_PROTO`, `ADMIN_TOTP_ATTEMPT_LIMIT`, `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`, `DJANGO_SETTINGS_MODULE`, `PYTHON_DOTENV_DISABLED`, `ISOLATED_DB_PATH`, `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, and `CLOUDINARY_CLOUD_NAME`.

## API and routes

- `POST /api/v1/admin/auth/login` accepts an optional bounded `code`; with no code and an enabled enrollment it returns `{"two_factor_required": true}` and creates no session. Invalid codes are rejected through the existing generic authentication handler.
- `GET /api/v1/admin/auth/security` returns only enrollment/pending state, an unused recovery-code count, and bounded session metadata.
- `POST /api/v1/admin/auth/sessions/revoke` revokes one active session owned by the caller; `POST /api/v1/admin/auth/revoke-all` remains available for every session.
- `POST /api/v1/admin/auth/two-factor/setup` returns the encrypted secret's plaintext, provisioning URI, and ten recovery codes exactly once. An already-enabled enrollment cannot be replaced by password alone.
- `POST /api/v1/admin/auth/two-factor/enable` requires a current authenticator code. Enabling does not consume that code for login.
- `POST /api/v1/admin/auth/two-factor/disable` and `POST /api/v1/admin/auth/two-factor/recovery-codes` require the password plus a valid current second factor; regeneration immediately invalidates prior codes.
- `GET|POST /api/admin/security` is the same-origin BFF. It accepts only `setup`, `enable`, `disable`, `recovery`, and `revoke-session`, validates all field shapes/sizes, and returns only allowlisted fields.
- `/api/admin/[action]` accepts only `login`, `refresh`, `logout`, `revoke-all`, `csrf`, and `me`; login forwards the optional second-factor code unchanged.
- `/api/studio/[resource]` and `/api/studio/[resource]/[id]` resolve backend paths through `studio-allowlist.ts`; no client-supplied fragment reaches `new URL`.
- `/admin/security` is the owner UX for enrollment, one-time recovery codes, and session management.

## Security review

| Area | Control implemented | Residual risk / owner action |
| --- | --- | --- |
| Authorization | Django remains authoritative with `InternalOnly`, JWT, active-session, and superuser checks. BFF allowlists do not grant access. Session revocation is checked on each access request. | Restrict Django network access to the BFF and review proxy rules. |
| CSRF | Exact `Origin` check plus HttpOnly double-submit token for all mutations, including login, refresh, 2FA changes, and revocation. Cookies are `SameSite=Lax`. | Do not rewrite `Origin` ambiguously at the edge. |
| XSS | React escaping, existing server-side rich-text sanitizer, and static CSP with no remote scripts or framing. | Static Next.js CSP uses `'unsafe-inline'` for scripts/styles; nonce-based CSP requires dynamic rendering and is incompatible with the current partial-prerender configuration. Review new scripts/providers. |
| SSRF | Fixed BFF allowlist and positive-integer IDs; resource keys map to fixed backend paths. | Re-review the allowlist before adding a proxy target; do not add generic proxy paths. |
| Upload abuse | Existing managed IDs, checksums, validation, private-by-default assets, and ready/pending/failed states remain. New reconciliation is read-only. | Verify real Cloudinary authenticated-delivery restrictions and account limits. |
| SQL injection | Django ORM and parameterized queries only; no string-built SQL in Phase 27. | Keep raw SQL parameterized in future changes. |
| Rate limits | Login 10/minute; second-factor `ADMIN_TOTP_ATTEMPT_LIMIT` (default 5)/minute keyed by HMAC of user/IP; existing newsletter limits retained. | Django's default cache is per-process. Configure a shared cache and edge/WAF limits before production. |
| JWT revocation | Sessions carry IDs; refresh rotates the refresh ID and replay revokes the session. Access tokens remain valid at most five minutes after revocation. | Multi-tab refresh races can sign out a session; cross-tab coordination is not implemented. |
| Secrets | Three independent secrets of at least 32 characters are enforced by deploy checks. TOTP secrets are encrypted; recovery codes are password-hashed. | Rotate manually with owner approval. Rotating `SECRET_KEY` or `JWT_SIGNING_KEY` invalidates sessions and makes stored TOTP secrets unreadable; re-enroll afterwards. |
| Headers/CSP | Global CSP, nosniff, referrer policy, permissions policy, frame deny, production HSTS, private noindex/no-store headers, and generic error boundary. | CSP explicitly allows `https://res.cloudinary.com` for images/media and `https://www.youtube-nocookie.com` for privacy-enhanced embeds. New origins require review. `SECURE_HSTS_PRELOAD` defaults off. |
| HTTPS | Production `DEBUG=False` requires explicit hosts and `DATABASE_URL`; Next.js rejects non-loopback HTTP URLs in production; Django requires HTTPS redirect and secure cookies. | Terminate TLS at a trusted edge and overwrite forwarded headers. `TRUST_X_FORWARDED_PROTO` is opt-in only. |
| Browser storage | No `localStorage`, `sessionStorage`, `indexedDB`, or `document.cookie` usage remains in frontend TypeScript; browser smoke test asserts empty storage. | Cookies use `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`, host-only scope, and advisory `Priority=high`. No `__Host-` prefix is used because local HTTP and the test harness set cookies by name; this is documented, not an authorization control. |
| Error redaction | BFF failures return fixed messages; admin error boundary does not display error text or digest; auth logs contain no passwords, codes, or tokens. | Review log retention and access control. |

## Evidence

Commands were run from the repository root unless noted. `DATABASE_URL` was unset for isolated backend commands, synthetic values were used, and frontend commands were run from `frontend/`. Long synthetic secret values are shown as placeholders below; no secret value is reproduced.

```text
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py check
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=<long-synthetic-key> DATABASE_URL=<synthetic-postgres-url> DEBUG=False \
  ALLOWED_HOSTS=example.com CSRF_TRUSTED_ORIGINS=https://example.com \
  JWT_SIGNING_KEY=<long-synthetic-key> INTERNAL_AUTH_SECRET=<long-synthetic-key> \
  TRUST_X_FORWARDED_PROTO=True SECURE_HSTS_PRELOAD=True ANALYTICS_ENABLED=False \
  backend/venv/bin/python backend/manage.py check --deploy
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py \
  test tests.test_security tests.test_auth --verbosity 1
Ran 19 tests in 0.951s
OK

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests --verbosity 1
Ran 194 tests in 16.396s
OK (skipped=4)
System check identified no issues (0 silenced).

env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py makemigrations --check --dry-run
No changes detected

env -u DATABASE_URL PYTHONPATH=backend backend/venv/bin/python backend/tests/restore_drill.py
restore drill: passed (57911 backup bytes, disposable databases only)

PYTHON_DOTENV_DISABLED=1 SECRET_KEY=local-schema-only backend/venv/bin/python \
  backend/manage.py spectacular --validate --format openapi-json --file /tmp/opencode/phase27-api-schema.json
OpenAPI validation: passed

PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py
BFF origin, CSRF, login, 2FA challenge/code forwarding, profile/settings/identity/career/portfolio/writing
publication, confidential redaction, rich-text studio workflow, conflict, offline degradation, rich-text
safety, PDF, import validation, mocked media, session security and logout: passed.

PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_bff.py
Next-to-Django liveness, unavailable DB, allowlist, invalid payload and timeout: passed.

backend/venv/bin/python -m pip check
No broken requirements found.

uvx pip-audit --requirement backend/requirements.txt --timeout 60
No known vulnerabilities found

git diff --check
passed

PYTHONDONTWRITEBYTECODE=1 backend/venv/bin/python -m compileall -q backend/core backend/config backend/tests
whitespace and Python compile: passed
```

The four skipped Django tests are the pre-existing PostgreSQL-only newsletter/search tests and are not claimed as passed.

From `frontend/`:

```text
npm run lint                                      # passed, no findings
npm run typecheck                                 # passed, no findings
env -u DATABASE_URL CLOUDINARY_CLOUD_NAME=test-cloud npm run build
✓ Compiled successfully in 53s
  Finished TypeScript in 3.6s ...
✓ Generating static pages using 3 workers (77/77) in 2.1s

npm audit --omit=dev --audit-level=high           # found 0 vulnerabilities
npm audit --audit-level=high                      # found 0 vulnerabilities

node scripts/capture-security.mjs
Security/recovery UI, session revocation, responsive widths, no browser storage, CSP and private headers: passed.
```

Dependency audit history: the first `uvx pip-audit --requirement backend/requirements.txt` run reported **49 known vulnerabilities in 2 packages**: `cryptography==46.0.7` and `Pillow==12.3.0`. The constraints were raised to fixed releases, reinstalled, and the final audit reported `No known vulnerabilities found`. One retry timed out against the advisory service before `--timeout 60` was used; that was a transient tooling failure, not an unresolved application finding. An initial `check --deploy` with a short synthetic key produced Django `W009`; the final run used a long synthetic key and reported no issues.

Focused coverage confirms: secret encryption and hashed recovery codes; no plaintext codes stored; enabled enrollment cannot be replaced by password alone; login requires a second factor and accepts TOTP or a single-use recovery code; invalid/successive code failures are budgeted; password is required for setup/disable/regeneration; session revocation is scoped to the caller; missing internal secret is rejected; unsafe production settings produce expected deploy errors; media dry-run reports drift with no mutation; provider checks are read-only and fail closed without configuration. Invalid second-factor responses are asserted as `403` because the project's custom DRF handler maps `AuthenticationFailed` to `403`.

Read-only reconciliation was also exercised on a disposable migrated database under `/tmp/opencode`:

```text
reconcile_media --json
{"database_assets": 0, "invalid_public_ids": [], "missing_from_provider": [], "orphan_ready_assets": [],
 "provider_checked": false, "provider_incomplete": false, "public_delivery_mismatch": [],
 "unregistered_provider_assets": [], "used_unready_assets": []}

reconcile_media --json --check-provider --limit 0
CommandError: --limit must be between 1 and 1000.

reconcile_media --json --check-provider --limit 1  (no provider configuration)
CommandError: Provider reconciliation requires Cloudinary configuration.
```

A repository-wide scan for `localStorage`, `sessionStorage`, `indexedDB`, and `document.cookie` in frontend TypeScript returned `No matches found`. The browser smoke test additionally asserted no storage use, no horizontal overflow at 360/390/768/1024/1440 px, an admin `noindex` header, `no-store` caching, and CSP entries for Cloudinary and YouTube privacy-enhanced frames.

## Screenshots

Captured with headless Chrome against a fixture backend, synthetic session cookie, and isolated browser profile. No production content or credentials appear.

- `report/assets/phase-27/login-second-factor.png` — admin login with the optional authenticator/recovery-code field and no-signup notice.
- `report/assets/phase-27/security-disabled.png` — Security page before enrollment, with active sessions and revoke controls.
- `report/assets/phase-27/security-enabled.png` — enabled TOTP status, one-time recovery-code state, and session revocation result.
- `report/assets/phase-27/security-mobile.png` — mobile-width Security page layout.

Temporary servers and browser profiles were stopped/removed after capture.

## Owner actions and limitations

1. Supply independent `SECRET_KEY`, `JWT_SIGNING_KEY`, and `INTERNAL_AUTH_SECRET` values privately. The same internal secret must be configured in Django and the Next.js server; it must not be a `NEXT_PUBLIC_` variable.
2. Set explicit `ALLOWED_HOSTS`, HTTPS `CSRF_TRUSTED_ORIGINS`, exact `BACKEND_URL`/`NEXT_PUBLIC_SITE_URL`, and confirm `TRUST_X_FORWARDED_PROTO` matches the proxy topology. Enable `SECURE_HSTS_PRELOAD` only after confirming all subdomains; it defaults off because it is difficult to reverse.
3. Configure a shared Django cache and edge/WAF rate limits. The default local-memory cache is not a distributed brute-force defense.
4. Keep Django reachable only from the BFF network and review proxy handling of `Origin` and forwarded headers.
5. Enroll the single owner account in TOTP, store the ten recovery codes offline, and retain at least one unused code. There is no public signup, password reset, or self-service recovery if both the authenticator and all codes are lost; recovery then requires direct owner intervention.
6. Run `docs/backup-restore.md` on a disposable PostgreSQL instance before go-live. The automated drill verifies SQLite dump/load semantics only; `pg_dump`/`pg_restore`, provider versioning, backup encryption, retention, and off-site replication remain owner responsibilities.
7. Re-run `reconcile_media --json --check-provider` after provider changes. It is a capped read-only listing, not a cryptographic comparison of binary assets. Existing `cleanup_media_orphans` remains opt-in and requires explicit `--execute --confirm --actor-id`.
8. Review the static CSP before adding any script, media provider, or embed. `'unsafe-inline'` remains for scripts/styles because nonce-based CSP requires dynamic rendering and conflicts with partial prerendering.
9. Inherited gates remain unresolved: Phase 24B has no durable signed invalidation endpoint, replay protection, processor, or full lifecycle test, so shared public caching stays disabled; Phase 25 import/editorial approval lifecycle remains incomplete. This report does not close those gates.
10. No production restore, deploy, live email, credential rotation, or provider change was performed. No production data was read or modified.

## Rollback

With authorization, remove the Phase 27 source files, tests, docs entries, screenshots, and migration `0025_phase27_security_recovery.py`, then restore the modified files from the pre-phase tree. Do not drop a migrated production table without a reviewed backup and explicit approval. Preserve all existing uncommitted work, credentials, Git configuration, and `backend/db.sqlite3`; no commits, pushes, or deploys were made by this phase.
