"""Disposable backup/restore drill. PostgreSQL only.

Requires POSTGRES_TEST_URL pointing at a loopback PostgreSQL service and
TEST_DATABASE_NAME starting with ``test_``. Never reads DATABASE_URL.
"""
import os
from urllib.parse import urlsplit

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.test_settings')
os.environ.setdefault('PYTHON_DOTENV_DISABLED', '1')
os.environ.setdefault('SECRET_KEY', 'isolated-restore-drill-key')
os.environ.pop('DATABASE_URL', None)

if not os.environ.get('POSTGRES_TEST_URL'):
    raise SystemExit('POSTGRES_TEST_URL is required for the restore drill.')
if not os.environ.get('TEST_DATABASE_NAME', '').startswith('test_'):
    raise SystemExit('TEST_DATABASE_NAME must be a separate name starting with test_.')

import django  # noqa: E402

django.setup()

from django.contrib.auth import get_user_model  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.db import connections  # noqa: E402

import tempfile
from pathlib import Path

ROOT = Path('/tmp/opencode')
ROOT.mkdir(parents=True, exist_ok=True)
work = tempfile.TemporaryDirectory(prefix='restore-drill-', dir=str(ROOT))
backup = Path(work.name) / 'backup.json'

try:
    call_command('migrate', verbosity=0, interactive=False)
    owner = get_user_model().objects.create_superuser(username='restore-owner', password='isolated-password')
    from core.content_services import create_profile  # noqa: E402
    create_profile(actor=owner, slug='restore-marker', display_name='Disposable restore marker')

    call_command('dumpdata', '--natural-foreign', '--natural-primary', '--indent', '2',
                 '--exclude', 'sessions', '--exclude', 'admin.logentry', output=str(backup))
    assert backup.stat().st_size > 0

    # Restore into a fresh disposable test database by recreating schema.
    call_command('flush', verbosity=0, interactive=False)
    call_command('loaddata', str(backup), verbosity=0)

    restored = get_user_model().objects.get(username='restore-owner')
    from core.models import SiteProfile  # noqa: E402
    profile = SiteProfile.objects.get(slug='restore-marker')
    assert restored.is_superuser and profile.display_name == 'Disposable restore marker'
    print(f'restore drill: passed ({backup.stat().st_size} backup bytes, disposable PostgreSQL only)')
finally:
    connections.close_all()
    work.cleanup()
