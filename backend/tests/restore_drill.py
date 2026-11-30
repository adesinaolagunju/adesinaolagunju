"""Disposable backup/restore drill. Uses only temporary SQLite files.

This script never reads DATABASE_URL and never touches backend/db.sqlite3.
It creates a source database, writes a natural-key JSON backup, migrates a
second disposable database, loads the backup, and verifies representative data.
"""
import os
import tempfile
from pathlib import Path

ROOT = Path('/tmp/opencode')
ROOT.mkdir(parents=True, exist_ok=True)
work = tempfile.TemporaryDirectory(prefix='restore-drill-', dir=str(ROOT))
source = Path(work.name) / 'source.sqlite3'
target = Path(work.name) / 'target.sqlite3'
backup = Path(work.name) / 'backup.json'

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'config.test_settings',
    'PYTHON_DOTENV_DISABLED': '1',
    'SECRET_KEY': 'isolated-restore-drill-key',
    'ISOLATED_DB_PATH': str(source),
})
os.environ.pop('DATABASE_URL', None)

import django  # noqa: E402

django.setup()

from django.conf import settings  # noqa: E402
from django.contrib.auth import get_user_model  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.db import connections  # noqa: E402

try:
    call_command('migrate', verbosity=0, interactive=False)
    owner = get_user_model().objects.create_superuser(username='restore-owner', password='isolated-password')
    from core.content_services import create_profile  # noqa: E402
    create_profile(actor=owner, slug='restore-marker', display_name='Disposable restore marker')

    call_command('dumpdata', '--natural-foreign', '--natural-primary', '--indent', '2',
                 '--exclude', 'sessions', '--exclude', 'admin.logentry', output=str(backup))
    assert backup.stat().st_size > 0

    connections.close_all()
    settings.DATABASES['default']['NAME'] = str(target)
    connections['default'].settings_dict['NAME'] = str(target)
    call_command('migrate', verbosity=0, interactive=False)
    call_command('loaddata', str(backup), verbosity=0)

    restored = get_user_model().objects.get(username='restore-owner')
    from core.models import SiteProfile  # noqa: E402
    profile = SiteProfile.objects.get(slug='restore-marker')
    assert restored.is_superuser and profile.display_name == 'Disposable restore marker'
    print(f'restore drill: passed ({backup.stat().st_size} backup bytes, disposable databases only)')
finally:
    connections.close_all()
    work.cleanup()
