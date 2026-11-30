import os
import subprocess
import sys
import unittest
from pathlib import Path


BACKEND = Path(__file__).resolve().parent.parent


def load_settings(**values):
    env = {
        'PATH': os.environ.get('PATH', ''),
        'PYTHONDONTWRITEBYTECODE': '1',
        'PYTHON_DOTENV_DISABLED': '1',
        'SECRET_KEY': 'test-only-key',
        **values,
    }
    return subprocess.run(
        [sys.executable, '-c', (
            "from config import settings; "
            "db = settings.DATABASES['default']; "
            "print(db.get('CONN_MAX_AGE'), db.get('OPTIONS', {}).get('sslmode'), "
            "db.get('OPTIONS', {}).get('prepare_threshold'), "
            "db.get('TEST', {}).get('NAME'))"
        )],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


class SettingsTests(unittest.TestCase):
    def test_hosted_database_requires_ssl_no_persistence_and_no_prepare(self):
        result = load_settings(DATABASE_URL='postgresql://user:pass@db.example.test/app')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), '0 require 0 None')

    def test_disposable_database_name(self):
        result = load_settings(
            DATABASE_URL='postgresql://user:pass@localhost/app',
            TEST_DATABASE_NAME='test_app',
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), '0 None None test_app')

    def test_invalid_urls_and_unsafe_test_names_fail(self):
        for values in (
            {'DATABASE_URL': 'sqlite:///somewhere'},
            {'DATABASE_URL': 'postgresql://'},
            {'DATABASE_URL': 'postgresql://user:pass@db.example.test/app?sslmode=disable'},
            {'DATABASE_URL': 'postgresql://localhost/app', 'TEST_DATABASE_NAME': 'app'},
        ):
            with self.subTest(values=list(values)):
                self.assertNotEqual(load_settings(**values).returncode, 0)

    def test_production_requires_key_hosts_and_database(self):
        for values in (
            {'DEBUG': 'false', 'SECRET_KEY': ''},
            {'DEBUG': 'false', 'ALLOWED_HOSTS': ''},
            {'DEBUG': 'false', 'ALLOWED_HOSTS': 'example.test', 'DATABASE_URL': ''},
        ):
            with self.subTest(values=list(values)):
                self.assertNotEqual(load_settings(**values).returncode, 0)

    def test_invalid_bool_and_csrf_origin_fail(self):
        self.assertNotEqual(load_settings(DEBUG='sometimes').returncode, 0)
        self.assertNotEqual(load_settings(CSRF_TRUSTED_ORIGINS='not-an-origin').returncode, 0)
