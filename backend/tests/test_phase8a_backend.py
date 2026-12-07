"""Phase 8a backend: every API response is marked noindex, nofollow (the website is indexed, not the API)."""
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient


@override_settings(ALLOWED_HOSTS=['testserver'])
class ApiNoindexTests(SimpleTestCase):
    databases = {'default'}

    def test_public_api_responses_carry_noindex_even_when_not_found(self):
        client = APIClient()
        for path in ['/api/v1/public/homepage', '/api/v1/public/does-not-exist']:
            response = client.get(path)
            self.assertEqual(response.get('X-Robots-Tag'), 'noindex, nofollow', path)

    def test_non_api_responses_are_not_marked(self):
        response = APIClient().get('/health')
        self.assertIsNone(response.get('X-Robots-Tag'))
