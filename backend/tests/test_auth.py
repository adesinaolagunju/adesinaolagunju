from datetime import timedelta
import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone

from core.models import AdminSession


@override_settings(ALLOWED_HOSTS=['testserver'])
class AdminAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.internal = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET}

    def login(self):
        return self.client.post('/api/v1/admin/auth/login',
                                {'username': 'owner', 'password': 'test-password'},
                                content_type='application/json', **self.internal)

    def test_login_me_logout_and_direct_bypass(self):
        self.assertEqual(self.client.post('/api/v1/admin/auth/login', {}, content_type='application/json').status_code, 403)
        tokens = self.login().json()
        headers = {**self.internal, 'HTTP_AUTHORIZATION': 'Bearer ' + tokens['access']}
        self.assertEqual(self.client.get('/api/v1/admin/auth/me', **headers).status_code, 200)
        self.assertEqual(self.client.get('/api/v1/admin/auth/me', HTTP_AUTHORIZATION='Bearer ' + tokens['access']).status_code, 403)
        self.assertEqual(self.client.post('/api/v1/admin/auth/logout', **headers).status_code, 204)
        self.assertNotEqual(self.client.get('/api/v1/admin/auth/me', **headers).status_code, 200)

    def test_login_session_lasts_two_days(self):
        # Owner request: signing in stays valid for two days, refreshed automatically in between.
        self.assertEqual(settings.ADMIN_SESSION_DAYS, 2)
        tokens = self.login().json()
        session = AdminSession.objects.get()
        lifetime = session.expires_at - timezone.now()
        self.assertGreater(lifetime, timedelta(days=2) - timedelta(minutes=1))
        refresh = jwt.decode(tokens['refresh'], settings.JWT_SIGNING_KEY, algorithms=['HS256'])
        self.assertLess(abs(refresh['exp'] - session.expires_at.timestamp()), 5)
        access = jwt.decode(tokens['access'], settings.JWT_SIGNING_KEY, algorithms=['HS256'])
        self.assertLess(abs(access['exp'] - (timezone.now() + timedelta(minutes=settings.ADMIN_ACCESS_TOKEN_MINUTES)).timestamp()), 5)

    def test_refresh_rotation_and_replay_revokes_session(self):
        tokens = self.login().json()
        path = '/api/v1/admin/auth/refresh'
        first = self.client.post(path, {'refresh': tokens['refresh']}, content_type='application/json', **self.internal)
        self.assertEqual(first.status_code, 200)
        second = self.client.post(path, {'refresh': tokens['refresh']}, content_type='application/json', **self.internal)
        self.assertNotEqual(second.status_code, 200)
        headers = {**self.internal, 'HTTP_AUTHORIZATION': 'Bearer ' + first.json()['access']}
        self.assertNotEqual(self.client.get('/api/v1/admin/auth/me', **headers).status_code, 200)
        self.assertIsNotNone(AdminSession.objects.get().revoked_at)

    def test_disabled_and_non_superuser_denied_on_every_request(self):
        tokens = self.login().json()
        headers = {**self.internal, 'HTTP_AUTHORIZATION': 'Bearer ' + tokens['access']}
        for field in ('is_active', 'is_superuser'):
            setattr(self.user, field, False)
            self.user.save(update_fields=[field])
            self.assertNotEqual(self.client.get('/api/v1/admin/auth/me', **headers).status_code, 200)
            setattr(self.user, field, True)
            self.user.save(update_fields=[field])
        self.user.is_superuser = False
        self.user.save(update_fields=['is_superuser'])
        self.assertNotEqual(self.login().status_code, 200)

    def test_invalid_and_expired_tokens_are_denied(self):
        tokens = self.login().json()
        claims = jwt.decode(tokens['access'], settings.JWT_SIGNING_KEY, algorithms=['HS256'])
        claims['exp'] = timezone.now() - timedelta(seconds=1)
        expired = jwt.encode(claims, settings.JWT_SIGNING_KEY, algorithm='HS256')
        for token in ('invalid', expired):
            self.assertNotEqual(self.client.get('/api/v1/admin/auth/me', **self.internal,
                                                HTTP_AUTHORIZATION='Bearer ' + token).status_code, 200)

    def test_revoke_all(self):
        a = self.login().json()
        b = self.login().json()
        headers = {**self.internal, 'HTTP_AUTHORIZATION': 'Bearer ' + a['access']}
        self.assertEqual(self.client.post('/api/v1/admin/auth/revoke-all', **headers).status_code, 204)
        self.assertNotEqual(self.client.get('/api/v1/admin/auth/me', **self.internal,
                                            HTTP_AUTHORIZATION='Bearer ' + b['access']).status_code, 200)

    def test_bad_credentials_are_throttled(self):
        for _ in range(10):
            response = self.client.post('/api/v1/admin/auth/login',
                                        {'username': 'owner', 'password': 'wrong'},
                                        content_type='application/json', **self.internal)
            self.assertNotEqual(response.status_code, 200)
        self.assertEqual(self.login().status_code, 429)
