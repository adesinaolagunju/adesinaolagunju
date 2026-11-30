import os
from pathlib import Path
from urllib.parse import urlsplit

from .settings import *  # noqa: F403

DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}

# Explicit opt-in for disposable restore drills and isolated smoke tests.
# A path outside the approved temporary root is rejected; never derive this
# from DATABASE_URL, which may identify a development or production target.
ISOLATED_DB_PATH = os.environ.get('ISOLATED_DB_PATH', '')
if ISOLATED_DB_PATH:
    isolated = Path(ISOLATED_DB_PATH).resolve()
    approved_root = Path('/tmp/opencode').resolve()
    if isolated.parent != approved_root and approved_root not in isolated.parents:
        raise RuntimeError('ISOLATED_DB_PATH must be inside /tmp/opencode.')
    if isolated.suffix != '.sqlite3':
        raise RuntimeError('ISOLATED_DB_PATH must end in .sqlite3.')
    DATABASES['default']['NAME'] = str(isolated)

JWT_SIGNING_KEY = 'isolated-test-key-only-not-for-production-123456789'
INTERNAL_AUTH_SECRET = 'isolated-test-internal-only-123456789'
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']

# Explicit opt-in only. Never derive this from DATABASE_URL; that may be a production target.
NEWSLETTER_TEST_POSTGRES_URL = os.environ.get('NEWSLETTER_TEST_POSTGRES_URL', '')
if NEWSLETTER_TEST_POSTGRES_URL:
    import dj_database_url

    parsed = urlsplit(NEWSLETTER_TEST_POSTGRES_URL)
    if parsed.scheme not in ('postgres', 'postgresql'):
        raise RuntimeError('NEWSLETTER_TEST_POSTGRES_URL must be a PostgreSQL URL.')
    DATABASES['newsletter_pg'] = dj_database_url.parse(NEWSLETTER_TEST_POSTGRES_URL, conn_max_age=0)
