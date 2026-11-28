# Environment and database setup

Never commit real credentials. Copy the example files to ignored local environment files and fill in values privately. Existing `backend/.env` is not modified by this phase. Local frontend and backend ports are 3000 and 8000.

Backend loads `backend/.env` with python-dotenv; existing process environment values take precedence. `SECRET_KEY` is required. `DEBUG` accepts true/false, 1/0, yes/no, or on/off and defaults to true for the existing local scaffold. `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS` are comma-separated; production (`DEBUG=False`) requires explicit hosts and `DATABASE_URL`. HTTPS redirect and secure session/CSRF cookies are enabled when debug is off; production also needs correct HTTPS proxy configuration and deployment review.

`DATABASE_URL` must be PostgreSQL. Hosted hosts require TLS (`sslmode=require` by default; `verify-ca` or `verify-full` can be configured via the URL). Loopback hosts may use local PostgreSQL without TLS. Connection lifetime is zero for pooler compatibility. `TEST_DATABASE_NAME` is optional and must start with `test_` and differ from the primary name; without it Django uses its standard `test_`-prefixed database. Test runs create and destroy their test database; use a disposable server/account and never point test configuration at production.

`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, and `CONTACT_RECEIVER_EMAIL` are loaded as settings but the integrations are not implemented.

The `django.db.backends` logger is restricted to warnings and above to avoid routine SQL and parameter logging. This is not a general-purpose secret scrubber; do not log environment values, URLs, request bodies, or exception details containing sensitive data.

Next.js validates `BACKEND_URL` (server-side configuration only) and `NEXT_PUBLIC_SITE_URL` (public browser-visible site URL) in `next.config.ts`. They default to `http://localhost:8000` and `http://localhost:3000` respectively for the current starter. No BFF or API integration exists yet. Next.js inlines `NEXT_PUBLIC_` variables at build time; never put provider credentials there.

Install backend dependencies with `python -m pip install -r requirements.txt`. After explicitly identifying a safe development PostgreSQL target, review `python manage.py migrate --plan` and run `python manage.py migrate`; create a superuser only after confirming that target. The existing SQLite file is not imported or modified. Existing credentials previously appeared in source/session output; the owner manages their lifecycle.
