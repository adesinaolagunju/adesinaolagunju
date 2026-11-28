# Administrator authentication

This phase adds `/admin` and `/admin/dashboard` to Next.js. The dashboard renders only a public verification shell until a server-verified session succeeds; it never derives authorization from browser role claims. It makes uncached requests and keeps JWTs out of JavaScript and localStorage.

Configure independent, random values of at least 32 characters for backend `JWT_SIGNING_KEY` and `INTERNAL_AUTH_SECRET`; the JWT key must differ from Django's `SECRET_KEY` and the internal secret. Set the same `INTERNAL_AUTH_SECRET` privately in the Next.js server environment. Neither secret belongs in a `NEXT_PUBLIC_` variable. Configure `BACKEND_URL` and the exact public `NEXT_PUBLIC_SITE_URL` origin; public Next.js variables may be fixed at build time. The BFF fails closed without the internal secret and Django fails closed without its signing key.

The BFF issues host-only, HttpOnly, SameSite=Lax access and refresh cookies; production cookies are Secure. Mutations, including login and refresh, require an exact Origin match and a random double-submit CSRF token returned by the same-origin CSRF endpoint and compared with an HttpOnly cookie. Backend auth routes require the server-only internal header, and protected operations verify JWT signature, expiration, current server-side session, and active superuser status. Production deployments must protect the BFF-to-Django network with TLS and restrict direct access; the shared secret is not a substitute for transport security.

Access tokens last at most five minutes; refresh tokens rotate on use and last at most seven days from session creation. Reuse of an older refresh token revokes the session. Concurrent refreshes (for example from multiple tabs) can therefore sign out that session; coordination across tabs is not implemented. Revoke-all revokes every active session for the account. Logout and revoke-all retry once through refresh if the access token has expired. No signup, password reset, or browser-facing credential API other than the admin login is provided. Successful and failed authentication events are logged without passwords or tokens.

Login is throttled at 10 attempts per minute using Django's configured cache and observed backend client IP. The default local-memory cache is per process, and BFF requests can share one apparent IP; it is **not** a distributed or per-user production brute-force defense. Configure a shared cache and trusted proxy/edge rate limiting before deployment. Configure a reliable audit log sink and review retention. Existing CSRF and secure cookie deployment settings, HTTPS forwarding, host validation, and network policy also require deployment review.

The `core.0001_initial` migration creates the revocable session table. Apply migrations only after confirming a safe development PostgreSQL target; do not import or migrate the existing SQLite file. After database confirmation, the owner may run `python manage.py createsuperuser` manually. No user is created by application code.

Tests use `config.test_settings` and isolated temporary SQLite databases only:

```sh
PYTHONDONTWRITEBYTECODE=1 PYTHON_DOTENV_DISABLED=1 SECRET_KEY=isolated-test-key DJANGO_SETTINGS_MODULE=config.test_settings backend/venv/bin/python backend/manage.py test tests
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=backend backend/venv/bin/python backend/tests/integration_auth.py
```

The integration script requires a frontend production build and creates disposable test users in a temporary database under `/tmp/opencode`; it starts and stops local servers and does not touch the configured database.
