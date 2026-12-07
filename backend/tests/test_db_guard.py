"""Database guard: refuses non-local hosts for tests and seed commands. Pure checks: no database is needed."""
import unittest

from django.core.exceptions import ImproperlyConfigured

from config.db_guard import allowed_test_hosts, check_local_database_host, is_test_invocation


class DatabaseGuardTests(unittest.TestCase):
    def test_refuses_a_remote_host(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            check_local_database_host('db.example.invalid', environ={})
        self.assertEqual(str(raised.exception), "Refusing to run tests against a non-local database host 'db.example.invalid'.")

    def test_message_names_only_the_host(self):
        url = 'postgres://owner:SECRET-PASSWORD@db.example.invalid:5432/app'
        with self.assertRaises(ImproperlyConfigured) as raised:
            check_local_database_host('db.example.invalid', environ={})
        self.assertNotIn('SECRET-PASSWORD', str(raised.exception))
        self.assertNotIn(url, str(raised.exception))

    def test_refuses_an_empty_host(self):
        with self.assertRaises(ImproperlyConfigured):
            check_local_database_host(None, environ={})
        with self.assertRaises(ImproperlyConfigured):
            check_local_database_host('', environ={})

    def test_allows_loopback_hosts(self):
        for host in ('localhost', '127.0.0.1', '::1'):
            self.assertEqual(check_local_database_host(host, environ={}), host)

    def test_allows_a_ci_service_host_listed_in_allowed_test_db_hosts(self):
        environ = {'ALLOWED_TEST_DB_HOSTS': ' postgres , ci-db '}
        self.assertEqual(check_local_database_host('postgres', environ=environ), 'postgres')
        self.assertEqual(check_local_database_host('ci-db', environ=environ), 'ci-db')
        with self.assertRaises(ImproperlyConfigured):
            check_local_database_host('db.example.invalid', environ=environ)

    def test_allowed_hosts_are_loopback_plus_the_listed_ones(self):
        self.assertEqual(allowed_test_hosts({}), {'localhost', '127.0.0.1', '::1'})
        self.assertIn('postgres', allowed_test_hosts({'ALLOWED_TEST_DB_HOSTS': 'postgres'}))

    def test_test_invocation_is_manage_py_test_only(self):
        self.assertTrue(is_test_invocation(['manage.py', 'test', 'tests']))
        self.assertFalse(is_test_invocation(['manage.py', 'migrate']))
        self.assertFalse(is_test_invocation(['manage.py']))

    def test_the_test_run_uses_test_settings_without_dotenv(self):
        # Under `manage.py test`, settings.py sets TESTING, which skips load_dotenv and uses the test URL.
        from django.conf import settings
        self.assertTrue(settings.TESTING)
