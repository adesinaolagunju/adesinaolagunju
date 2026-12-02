from unittest.mock import MagicMock, patch
from uuid import UUID
from types import SimpleNamespace

from django.test import SimpleTestCase, override_settings

from core.permissions import IsSuperuser, PublicReadOnly


@override_settings(ALLOWED_HOSTS=['testserver'])
class HealthAPITests(SimpleTestCase):
    def test_permission_conventions(self):
        self.assertTrue(PublicReadOnly().has_permission(SimpleNamespace(method='GET'), None))
        self.assertFalse(PublicReadOnly().has_permission(SimpleNamespace(method='POST'), None))
        self.assertFalse(IsSuperuser().has_permission(
            SimpleNamespace(user=SimpleNamespace(is_authenticated=True, is_active=True, is_superuser=False)), None,
        ))
        self.assertTrue(IsSuperuser().has_permission(
            SimpleNamespace(user=SimpleNamespace(is_authenticated=True, is_active=True, is_superuser=True)), None,
        ))
        self.assertFalse(IsSuperuser().has_permission(
            SimpleNamespace(user=SimpleNamespace(is_authenticated=True, is_active=False, is_superuser=True)), None,
        ))

    def test_root_returns_welcome_text(self):
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content.decode(), 'Welcome to Adesina Olagunju Personal Brand')
        self.assertTrue(response['Content-Type'].startswith('text/plain'))

    @patch('core.views.connection')
    def test_liveness_and_request_id(self, connection):
        connection.cursor.return_value.__enter__.return_value = MagicMock()
        response = self.client.get('/api/v1/health/live')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['status'], 'ok')
        self.assertEqual(str(UUID(data['request_id'])), response['X-Request-ID'])
        self.assertTrue(data['timestamp'].endswith('Z'))
        connection.cursor.return_value.__enter__.return_value.execute.assert_called_once_with('SELECT 1')

    @patch('core.views.connection')
    def test_liveness_survives_a_database_failure(self, connection):
        connection.cursor.side_effect = RuntimeError('private database detail')
        response = self.client.get('/api/v1/health/live')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['status'], 'ok')
        self.assertNotIn('private database detail', response.content.decode())

    @patch('core.views.connection')
    def test_readiness_success(self, connection):
        connection.cursor.return_value.__enter__.return_value = MagicMock()
        response = self.client.get('/api/v1/health/ready')
        self.assertEqual(response.status_code, 200)
        connection.cursor.return_value.__enter__.return_value.execute.assert_called_once_with('SELECT 1')

    @patch('core.views.connection')
    def test_readiness_failure_does_not_expose_database_details(self, connection):
        connection.cursor.side_effect = RuntimeError('private database detail')
        response = self.client.get('/api/v1/health/ready')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['error']['code'], 'not_ready')
        self.assertNotIn('private database detail', response.content.decode())

    def test_api_404_and_405_are_enveloped(self):
        for method, path, expected in (
            ('get', '/api/v1/missing', 404),
            ('post', '/api/v1/health/live', 405),
        ):
            with self.subTest(path=path):
                response = getattr(self.client, method)(path)
                self.assertEqual(response.status_code, expected)
                self.assertIn('error', response.json())
                self.assertEqual(response.json()['request_id'], response['X-Request-ID'])

    def test_schema_has_health_contract(self):
        response = self.client.get('/api/v1/schema')
        self.assertEqual(response.status_code, 200)
        schema = response.json()
        self.assertIn('/api/v1/health/live', schema['paths'])
        self.assertIn('/api/v1/health/ready', schema['paths'])
        properties = schema['components']['schemas']['Health']['properties']
        self.assertEqual(set(properties), {'status', 'timestamp', 'request_id'})
        self.assertEqual(properties['status']['allOf'][0]['$ref'], '#/components/schemas/StatusEnum')
        self.assertEqual(schema['components']['schemas']['StatusEnum']['enum'], ['ok'])
        self.assertEqual(properties['timestamp']['format'], 'date-time')
        self.assertEqual(properties['request_id']['format'], 'uuid')
