"""Test settings. PostgreSQL only.

Requires POSTGRES_TEST_URL pointing at a loopback PostgreSQL service and
TEST_DATABASE_NAME starting with ``test_``. Django creates and destroys the
isolated test database; the configured database is only a maintenance
connection. Never point this at production or shared infrastructure.
"""
import os
from urllib.parse import urlsplit

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from .db_guard import check_local_database_host
from .settings import *  # noqa: F403

_test_url = os.environ.get('POSTGRES_TEST_URL', '') or os.environ.get('DATABASE_URL', '')
if not _test_url:
    raise ImproperlyConfigured(
        'POSTGRES_TEST_URL (or DATABASE_URL) is required for tests. PostgreSQL is the only supported database.'
    )

try:
    _parsed = urlsplit(_test_url)
    if (_parsed.scheme not in ('postgres', 'postgresql') or not _parsed.hostname
            or not _parsed.path.strip('/')):
        raise ValueError
    _database = dj_database_url.parse(_test_url, conn_max_age=0)
except (TypeError, ValueError):
    raise ImproperlyConfigured('POSTGRES_TEST_URL must be a valid PostgreSQL URL.') from None

# Refuse any non-local host before Django creates or drops a database (see config/db_guard.py).
check_local_database_host(_parsed.hostname)

_test_name = os.environ.get('TEST_DATABASE_NAME', '')
if not _test_name.startswith('test_') or _test_name == _database['NAME']:
    raise ImproperlyConfigured('TEST_DATABASE_NAME must be a separate name starting with test_.')

_database['TEST'] = {'NAME': _test_name}
DATABASES = {'default': _database}

JWT_SIGNING_KEY = 'isolated-test-key-only-not-for-production-123456789'
INTERNAL_AUTH_SECRET = 'isolated-test-internal-only-123456789'
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
