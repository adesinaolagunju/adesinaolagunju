from .settings import *  # noqa: F403

DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
JWT_SIGNING_KEY = 'isolated-test-key-only-not-for-production-123456789'
INTERNAL_AUTH_SECRET = 'isolated-test-internal-only-123456789'
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
