"""Phase 29 permission matrix for every registered admin mutation endpoint.

The endpoint list is derived from the URL configuration rather than hand-copied,
so a newly added unsafe admin endpoint is automatically included. Requests are
made with empty JSON bodies; because all expected callers are denied before
validation or object lookup, no mutation can succeed.
"""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from core.authentication import issue_token
from core.models import AdminSession
from core.urls import admin_patterns

MUTATION_METHODS = ('post', 'put', 'patch', 'delete')
DENIED_STATUSES = {400, 401, 403, 404, 405, 429}


def mutation_endpoints():
    patterns, _namespace = admin_patterns
    endpoints = []
    for pattern in patterns:
        view = getattr(pattern.callback, 'cls', None)
        if view is None:
            continue
        methods = [method for method in MUTATION_METHODS
                   if any(method in klass.__dict__ for klass in view.mro())]
        if not methods:
            continue
        kwargs = {}
        for name, converter in pattern.pattern.converters.items():
            kwargs[name] = 1 if converter.__class__.__name__ == 'IntConverter' else 'fixture'
        path = reverse(f'api_admin:{pattern.name}', kwargs=kwargs)
        for method in methods:
            endpoints.append((method, path, pattern.name))
    return sorted(endpoints)


@override_settings(ALLOWED_HOSTS=['testserver'])
class AdminMutationPermissionMatrixTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.anonymous_headers = {}
        non_superuser = get_user_model().objects.create_user(
            username='ci-non-superuser', password='fixture-passphrase', is_superuser=False,
        )
        session = AdminSession.objects.create(
            user=non_superuser, expires_at=timezone.now() + timedelta(days=1),
        )
        token = issue_token(session, 'access')
        cls.non_superuser_headers = {
            'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
            'HTTP_AUTHORIZATION': f'Bearer {token}',
        }
        cls.wrong_secret_headers = {'HTTP_X_INTERNAL_AUTH': 'x' * 40}
        cls.missing_jwt_headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET}

    def setUp(self):
        cache.clear()

    def test_every_mutation_rejects_anonymous_and_non_superuser_callers(self):
        endpoints = mutation_endpoints()
        self.assertEqual(len(endpoints), 79)  # Phase 3: +1 media visibility; technology routes removed (-3); +1 enquiry types; R1: +2 theme; R4: +1 site chrome; R5: +1 home layout; R6: +2 site text and pages; R10: +1 site features; R9: +1 organisation merge; R11: +2 import preview and apply; +3 site delivery, make primary, delete profile; +2 setup check and complete (token-gated)
        callers = (
            ('anonymous', self.anonymous_headers),
            ('wrong-internal-secret', self.wrong_secret_headers),
            ('missing-jwt', self.missing_jwt_headers),
            ('non-superuser', self.non_superuser_headers),
        )
        for method, path, name in endpoints:
            for caller, headers in callers:
                with self.subTest(endpoint=name, method=method, caller=caller):
                    response = self.client.generic(
                        method.upper(), path, data='{}', content_type='application/json', **headers,
                    )
                    self.assertIn(response.status_code, DENIED_STATUSES)
                    self.assertNotIn('secret', response.content.decode().lower())
