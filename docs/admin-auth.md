# Administrator authentication

`/admin` is the only administrator entry point. The browser never receives a role claim that could be trusted for authorization: every Studio request is verified server-side through the same-origin Next.js BFF, and Django independently enforces the internal boundary, JWT signature, active revocable session, and superuser permission. JWTs are stored only in HttpOnly cookies; there is no public signup, password reset, browser-facing credential API, `localStorage`, `sessionStorage`, `indexedDB`, or `document.cookie` use.

Configure independent random values of at least 32 characters for backend `JWT_SIGNING_KEY` and `INTERNAL_AUTH_SECRET`; the JWT key must differ from Django's `SECRET_KEY` and the internal secret. Set the same `INTERNAL_AUTH_SECRET` privately in the Next.js server environment. Neither secret belongs in a `NEXT_PUBLIC_` variable. Configure `BACKEND_URL` and the exact public `NEXT_PUBLIC_SITE_URL` origin; public Next.js variables may be fixed at build time. Production Next.js configuration requires HTTPS URLs outside loopback. The BFF fails closed without the internal secret; Django fails closed without its signing key.

The BFF issues host-only, HttpOnly, `SameSite=Lax`, high-priority access and refresh cookies; production cookies are `Secure`. Cookies have no `Domain` attribute. The CSRF cookie is also HttpOnly and its random token is returned in JSON for the double-submit header. Mutations, including login, refresh, and all security changes, require an exact `Origin` match plus that token. `Cookie` priority is an advisory browser hint, not an authorization control; the `__Host-` prefix is not used because local development runs over plain HTTP and the current test harness sets cookies by name. Backend auth routes require the server-only internal header.

BFF authentication calls are time-bounded but allow for a cold startup: sign-in, refresh, logout and security mutations wait up to 15 seconds by default, while `GET /api/admin/me` and the security read wait up to 8 seconds. The write budget is configurable with the server-only `AUTH_UPSTREAM_TIMEOUT_MS` value (1000–60000 ms). A shorter budget could abort a login after Django had already created a session, so the browser showed a failure and a second attempt was needed. If the BFF times out, no cookies are issued and the user must sign in again; the frontend reports a temporary service problem rather than bad credentials.

Studio reads and writes use a separate upstream budget, `STUDIO_UPSTREAM_TIMEOUT_MS` (1000–120000 ms, default 30000 ms). The previous fixed 5-second budget could abort a successful Django save after a slow database round trip, leaving the form dirty and the browser’s unsaved-changes warning active. Raising the budget does not disable CSRF, authentication, input validation or revision checks; it only prevents a successful save from being reported as a service failure. Contact-message retries keep their separate 15-second budget.

Access tokens last at most 60 minutes (`ADMIN_ACCESS_TOKEN_MINUTES`, 5–120). Refresh tokens rotate on use and never outlive the server-side session, which expires two days after sign-in by default (`ADMIN_SESSION_DAYS`, 1–90; `ADMIN_REFRESH_TOKEN_DAYS` is also capped at the session). Reuse of an older refresh token revokes the session. Requests within one page share a single refresh, but concurrent refreshes from multiple tabs can still sign out that session because coordination across tabs is not implemented. `POST /api/admin/logout` revokes the current session and `POST /api/admin/revoke-all` revokes every active session for the account. Both retry once through refresh if the access token has expired. Successful and failed authentication events are logged without passwords, codes, or tokens.

## Optional two-factor authentication

Two-factor authentication is optional and is provisioned only from the authenticated Security and recovery page. It is deliberately not enabled by default because the site has a single owner account and no owner-approved second factor was supplied during implementation.

1. `POST /api/v1/admin/auth/two-factor/setup` requires the current password. It creates an encrypted TOTP secret and ten hashed one-time recovery codes. The secret, provisioning URI, and plaintext codes are returned exactly once; they are never logged or stored in plaintext. An already-enabled enrollment cannot be replaced without first disabling it with a password and current second factor.
2. `POST /api/v1/admin/auth/two-factor/enable` requires a current six-digit code from the authenticator app. Enabling does not consume that code for login.
3. When enabled, `POST /api/v1/admin/auth/login` first validates the password. Without `code` it returns `{"two_factor_required": true}` and creates no session. A code is either the current or immediately previous six-digit TOTP value, or one unused recovery code. A TOTP time step cannot be reused. Recovery codes are single-use and stored only with Django password hashes.
4. `POST /api/v1/admin/auth/two-factor/disable` and `POST /api/v1/admin/auth/two-factor/recovery-codes` each require the password plus a valid current second factor. Regenerating codes invalidates all previous codes immediately.
5. `GET /api/v1/admin/auth/security` reports only the enabled/pending state, a count of unused recovery codes, and bounded session metadata. `POST /api/v1/admin/auth/sessions/revoke` revokes one active session owned by the caller.

Second-factor attempts are budgeted at `ADMIN_TOTP_ATTEMPT_LIMIT` (default 5) per HMAC-derived user/IP key per minute, in addition to the existing 10-per-minute login throttle. These use Django's configured cache; with the default local-memory cache they are per-process and **not** a distributed brute-force defense. Configure a shared cache and trusted proxy/edge rate limiting before production deployment. Recovery requires a saved code or direct owner intervention; no password-reset or public recovery route exists. See `docs/security-recovery.md` for headers, deployment checks, and owner actions.

## Migration and tests

The `core.0001_initial` migration creates the revocable session table; `core.0025_phase27_security_recovery` adds the optional enrollment, hashed recovery codes, and session index. Apply migrations only after confirming a safe development PostgreSQL target. After database confirmation, the owner may run `python manage.py createsuperuser` manually. No user is created by application code.

Tests use `config.test_settings` and isolated temporary SQLite databases only:

```sh
env -u DATABASE_URL DJANGO_SETTINGS_MODULE=config.test_settings PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key backend/venv/bin/python backend/manage.py test tests
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py
```

The integration script requires a frontend production build and creates disposable test users in a temporary database under `/tmp/opencode`; it starts and stops local servers and does not touch the configured database. The final section exercises the real BFF 2FA challenge and code forwarding with an isolated authenticator secret.
