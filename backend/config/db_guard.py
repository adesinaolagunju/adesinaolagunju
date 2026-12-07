"""Database safety guard for tests and development-only commands.

Tests and seed commands must never run against a remote database. This module has no database
imports: it only inspects a host name, so it runs before Django opens any connection.

Allowed hosts: loopback (localhost, 127.0.0.1, ::1). CI may add a service-container host through
ALLOWED_TEST_DB_HOSTS (comma-separated). Anything else is refused. The message names the host only,
never the URL or its password.
"""
import os

from django.core.exceptions import ImproperlyConfigured

LOOPBACK_HOSTS = frozenset({'localhost', '127.0.0.1', '::1'})


def allowed_test_hosts(environ=None):
    environ = os.environ if environ is None else environ
    extra = {item.strip() for item in environ.get('ALLOWED_TEST_DB_HOSTS', '').split(',') if item.strip()}
    return LOOPBACK_HOSTS | extra


def check_local_database_host(host, environ=None):
    """Raise ImproperlyConfigured unless `host` is loopback or explicitly allowed. Fails closed on an empty host."""
    if not host or host not in allowed_test_hosts(environ):
        raise ImproperlyConfigured(f"Refusing to run tests against a non-local database host '{host or ''}'.")
    return host


def is_test_invocation(argv=None):
    """True for `manage.py test ...` (including when run under coverage, which keeps the manage.py path in argv)."""
    import sys
    argv = sys.argv if argv is None else argv
    return len(argv) > 1 and argv[1] == 'test'
