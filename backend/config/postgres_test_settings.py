"""Explicit opt-in settings for disposable PostgreSQL test runs.

This module never reads DATABASE_URL. A separate POSTGRES_TEST_URL must be
provided, together with a TEST_DATABASE_NAME that starts with ``test_``. Django
creates and destroys that isolated test database; the URL database is only a
maintenance connection. Loopback-only enforcement keeps this module unsuitable
for production or shared infrastructure.
"""
import os
from urllib.parse import urlsplit

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from .test_settings import *  # noqa: F401,F403

_test_url = os.environ.get('POSTGRES_TEST_URL', '')
if not _test_url:
    raise ImproperlyConfigured('POSTGRES_TEST_URL is required for PostgreSQL tests.')

try:
    _parsed = urlsplit(_test_url)
    if (_parsed.scheme not in ('postgres', 'postgresql') or not _parsed.hostname
            or not _parsed.path.strip('/')):
        raise ValueError
    _database = dj_database_url.parse(_test_url, conn_max_age=0)
except (TypeError, ValueError):
    raise ImproperlyConfigured('POSTGRES_TEST_URL must be a valid PostgreSQL URL.') from None

if _parsed.hostname not in ('localhost', '127.0.0.1', '::1'):
    raise ImproperlyConfigured('Disposable PostgreSQL tests must use a loopback service.')

_test_name = os.environ.get('TEST_DATABASE_NAME', '')
if not _test_name.startswith('test_') or _test_name == _database['NAME']:
    raise ImproperlyConfigured('TEST_DATABASE_NAME must be a separate name starting with test_.')

_database['TEST'] = {'NAME': _test_name}
DATABASES = {'default': _database}
