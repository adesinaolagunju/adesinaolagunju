# Security hardening and recovery

This document describes the Phase 27 security boundary and the owner actions that remain outside application code. It complements `docs/admin-auth.md` (authentication flow) and `docs/backup-restore.md` (backup/restore drill). No production data, credentials, deployment, live email, or provider changes are performed by the implementation.

## Risk review

| Area | Current control | Residual risk / owner action |
| --- | --- | --- |
| Authorization | Django enforces superuser-only admin APIs; BFF routes are allowlisted and never substitute for backend permission checks. Session revocation is checked on every access request. | Direct access to Django must be restricted to the BFF network. Review proxy rules and keep admin APIs off the public edge. |
| CSRF | Same-origin exact `Origin` check and random double-submit token for every mutation, including login, refresh, 2FA setup and session revocation. Cookies are `SameSite=Lax`. | Do not relax the origin check or place the BFF behind a proxy that rewrites `Origin` ambiguously. |
| XSS | React escaping and the existing server-side rich-text sanitizer/allowlist are used for article and editorial HTML. Static CSP disallows remote scripts and framing. | Static Next.js CSP needs `'unsafe-inline'` for scripts/styles; a nonce-based CSP would require dynamic rendering and is incompatible with the current partial-prerender configuration. Review third-party script additions before enabling them. |
| SSRF | Backend-to-URL inputs are validated against explicit host/scheme allowlists; BFF proxy targets are fixed map entries in `frontend/lib/studio-allowlist.ts`. Client input cannot reach `new URL` as a path fragment. | Re-run the allowlist review whenever a resource is added. Do not add generic proxy paths. |
| Upload abuse | Managed public IDs, checksums, fixed delivery folder, type/size validation, private-by-default visibility, and separate ready/pending/failed status remain in force. | Confirm real Cloudinary authenticated-delivery restrictions and account upload limits before go-live. |
| SQL injection | Django ORM and parameterized queries only; no string-built SQL in Phase 27. | Keep raw SQL out of future changes or use explicit parameterization. |
| Rate limits | Login 10/minute via DRF cache; second factor `ADMIN_TOTP_ATTEMPT_LIMIT` (default 5)/minute via HMAC-derived user/IP key; newsletter limits remain database-backed. | Default Django cache is per-process. Configure shared cache plus edge/WAF limits before production. |
| JWT revocation | Access/refresh tokens carry a session ID; refresh rotates the refresh ID and replay revokes the session. Single-session and all-session revocation are exposed in Studio. | Existing JWTs remain valid for at most five minutes after revocation. Multi-tab refresh races can sign out a session. |
| Secrets | `SECRET_KEY`, `JWT_SIGNING_KEY`, and `INTERNAL_AUTH_SECRET` must be distinct and at least 32 characters; deploy check fails otherwise. TOTP secrets are Fernet-encrypted using an HKDF-derived key; recovery codes are password-hashed. | Rotate credentials manually with owner approval. Rotating `SECRET_KEY` or `JWT_SIGNING_KEY` invalidates existing sessions and makes stored TOTP secrets unreadable; re-enroll afterwards. Never put secrets in `NEXT_PUBLIC_` variables or reports. |
| Headers/CSP | Global CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, and production HSTS are set in `next.config.ts`. Private admin/API paths add `no-store` and `noindex`. Django sets nosniff, same-origin referrer, `DENY` framing, and HTTPS redirect in production. | HSTS preload defaults to off and is an owner decision. Cloudinary `res.cloudinary.com` is allowed for images/media and `https://www.youtube-nocookie.com` for privacy-enhanced embeds; any new third-party origin requires an explicit CSP update. |
| HTTPS | Production `DEBUG=False` requires explicit `ALLOWED_HOSTS`, `DATABASE_URL`, HTTPS URLs, secure cookies, and a one-year HSTS minimum. `TRUST_X_FORWARDED_PROTO` is opt-in and only safe behind a proxy that overwrites the header. | Terminate TLS at a trusted edge; overwrite spoofable forwarded headers. Do not enable forwarded-proto trust on a directly exposed process. |
| Error redaction | BFF failures return fixed messages; Django errors contain generic codes, request ID and timestamp. The admin error boundary renders a fixed message and does not display `error.message` or `error.digest`. | Review log sinks for retention and access control; avoid logging request bodies or upstream exception text. |

## BFF allowlist

`frontend/lib/studio-allowlist.ts` is the single source of truth for Studio collection and detail proxy targets. Resource keys map to fixed backend paths; IDs must be positive integers and query keys/values are bounded in each route. Mutations require Origin/CSRF validation. The security BFF at `/api/admin/security` accepts only the five fixed actions `setup`, `enable`, `disable`, `recovery`, and `revoke-session`, and validates every field shape and size before it reaches Django. The generic `/api/admin/[action]` route accepts only `login`, `refresh`, `logout`, and `revoke-all` for POST; `csrf` and `me` are explicit GET actions. Login accepts an optional bounded second-factor `code` and forwards it unchanged to the backend.

## Deployment checks

Run the following with synthetic values in an isolated environment; it does not connect to the configured database:

```sh
env DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 \
  SECRET_KEY=<owner-managed-name-only> DATABASE_URL=postgres://placeholder:placeholder@127.0.0.1:5432/placeholder \
  DEBUG=False ALLOWED_HOSTS=<public-host> CSRF_TRUSTED_ORIGINS=https://<public-origin> \
  JWT_SIGNING_KEY=<owner-managed-name-only> INTERNAL_AUTH_SECRET=<owner-managed-name-only> \
  TRUST_X_FORWARDED_PROTO=True SECURE_HSTS_PRELOAD=True ANALYTICS_ENABLED=False \
  backend/venv/bin/python backend/manage.py check --deploy
```

Replace the placeholders locally from the owner's secret store; do not paste values into shell history, source files, issues, or reports. `core.checks.production_security_settings` adds deploy-only errors for short/reused secrets, missing or wildcard hosts, missing/insecure CSRF origins, disabled HTTPS redirect, insecure cookies, HttpOnly cookies disabled, and HSTS under one year. It emits warnings for subdomain HSTS, untrusted forwarded proto, and missing analytics ingest secret. The check does not prove that the edge actually overwrites forwarded headers or that TLS is correctly configured; that remains an owner verification.

## Isolated verification

The browser smoke test `node scripts/capture-security.mjs` from `frontend/` starts a fixture backend and headless Chrome, exercises the Security page through the real BFF, captures screenshots into `report/assets/phase-27/`, checks 360–1440 px widths, verifies that browser storage stays empty, and asserts the CSP/noindex/no-store headers. It uses only synthetic session and recovery-code fixtures. Backend negative tests are in `backend/tests/test_security.py`; the real Django + BFF 2FA challenge test is the final section of `backend/tests/integration_auth.py`.

## Owner actions before go-live

1. Supply independent secrets privately using the names in `backend/.env.example` and `frontend/.env.example`.
2. Set explicit `ALLOWED_HOSTS`, HTTPS `CSRF_TRUSTED_ORIGINS`, exact `BACKEND_URL`/`NEXT_PUBLIC_SITE_URL`, and confirm `TRUST_X_FORWARDED_PROTO` matches the proxy topology.
3. Decide whether to enable `SECURE_HSTS_PRELOAD`. Preload is effectively difficult to reverse; the default is off.
4. Configure shared cache/edge rate limits and a protected BFF-to-Django network.
5. Enroll the single owner account in TOTP, save the ten recovery codes offline, and keep at least one unused code. There is no self-service reset if both the authenticator and every recovery code are lost.
6. Review CSP when adding media providers or embeds; only Cloudinary images/media and YouTube privacy-enhanced frames are currently allowed.
7. Run the backup and restore drill in `docs/backup-restore.md` against a disposable database before and after each production migration.
