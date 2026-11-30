import io
import json
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.checks import Error
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings

from core.checks import production_security_settings
from core.models import AdminRecoveryCode, AdminSession, AdminTwoFactor, MediaAsset
from core.totp import current_code, decrypt_secret


@override_settings(ALLOWED_HOSTS=['testserver'])
class AdminSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.other = get_user_model().objects.create_superuser(username='other', password='test-password')
        self.internal = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET}

    def post(self, path, body=None, access=None, internal=True):
        headers = {**self.internal} if internal else {}
        if access:
            headers['HTTP_AUTHORIZATION'] = f'Bearer {access}'
        return self.client.post(path, body or {}, content_type='application/json', **headers)

    def get(self, path, access=None, internal=True):
        headers = {**self.internal} if internal else {}
        if access:
            headers['HTTP_AUTHORIZATION'] = f'Bearer {access}'
        return self.client.get(path, **headers)

    def login_response(self, username='owner', password='test-password', code=None):
        body = {'username': username, 'password': password}
        if code:
            body['code'] = code
        return self.post('/api/v1/admin/auth/login', body)

    def login(self, username='owner', password='test-password', code=None):
        return self.login_response(username, password, code).json()

    def session_headers(self, tokens=None):
        tokens = tokens or self.login()
        return {**self.internal, 'HTTP_AUTHORIZATION': f"Bearer {tokens['access']}"}

    def enroll(self):
        response = self.post('/api/v1/admin/auth/two-factor/setup',
                             {'password': 'test-password'}, self.login()['access'])
        self.assertEqual(response.status_code, 200)
        data = response.json()
        enabled = self.post('/api/v1/admin/auth/two-factor/enable',
                            {'code': current_code(data['secret'])}, self.login()['access'])
        self.assertEqual(enabled.status_code, 204)
        return data

    def test_setup_encrypts_secret_and_hashes_recovery_codes(self):
        data = self.enroll()
        enrollment = AdminTwoFactor.objects.get(user=self.user)
        self.assertTrue(enrollment.enabled)
        self.assertNotEqual(enrollment.secret_ciphertext, data['secret'])
        self.assertNotIn(data['secret'], enrollment.secret_ciphertext)
        self.assertEqual(decrypt_secret(enrollment.secret_ciphertext), data['secret'])
        self.assertEqual(enrollment.recovery_codes.count(), 10)
        for code in data['recovery_codes']:
            self.assertNotIn(code, enrollment.recovery_codes.values_list('code_hash', flat=True))

    def test_enabled_enrollment_cannot_be_replaced_with_password_alone(self):
        data = self.enroll()
        access = self.login(code=current_code(data['secret']))['access']
        response = self.post('/api/v1/admin/auth/two-factor/setup', {'password': 'test-password'}, access)
        self.assertEqual(response.status_code, 400)
        enrollment = AdminTwoFactor.objects.get(user=self.user)
        self.assertTrue(enrollment.enabled)
        self.assertEqual(decrypt_secret(enrollment.secret_ciphertext), data['secret'])

    def test_login_requires_second_factor_and_accepts_totp(self):
        data = self.enroll()
        self.assertEqual(self.login(), {'two_factor_required': True})
        self.assertIn('access', self.login(code=current_code(data['secret'])))
        failed = self.post('/api/v1/admin/auth/login',
                           {'username': 'owner', 'password': 'test-password', 'code': '000000'})
        self.assertEqual(failed.status_code, 403)

    def test_recovery_code_works_once(self):
        data = self.enroll()
        code = data['recovery_codes'][0]
        self.assertIn('access', self.login(code=code))
        self.assertEqual(self.login(code=code).get('error', {}).get('code'), 'authentication_failed')
        self.assertEqual(AdminRecoveryCode.objects.filter(used_at__isnull=False).count(), 1)

    def test_setup_and_changes_require_password(self):
        access = self.login()['access']
        self.assertEqual(self.post('/api/v1/admin/auth/two-factor/setup', {'password': 'wrong'}, access).status_code, 403)
        self.assertEqual(self.post('/api/v1/admin/auth/two-factor/setup', {'password': 'test-password'}, access).status_code, 200)
        self.assertEqual(self.post('/api/v1/admin/auth/two-factor/enable', {'code': '000000'}, access).status_code, 403)
        self.assertEqual(self.post('/api/v1/admin/auth/two-factor/disable',
                                   {'password': 'test-password', 'code': '000000'}, access).status_code, 403)

    def test_security_overview_and_single_session_revocation(self):
        first = self.login()
        second = self.login()
        response = self.get('/api/v1/admin/auth/security', first['access'])
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(len(body['sessions']), 2)
        self.assertFalse(body['two_factor_enabled'])
        other = next(item for item in body['sessions'] if not item['current'])
        revoke = self.post('/api/v1/admin/auth/sessions/revoke', {'session_id': other['id']}, first['access'])
        self.assertEqual(revoke.status_code, 204)
        self.assertNotEqual(self.get('/api/v1/admin/auth/me', second['access']).status_code, 200)
        self.assertEqual(self.get('/api/v1/admin/auth/me', first['access']).status_code, 200)

    def test_cannot_revoke_another_users_session(self):
        owner = self.login()
        other = self.login(username='other')
        other_id = str(AdminSession.objects.get(user=self.other).pk)
        response = self.post('/api/v1/admin/auth/sessions/revoke', {'session_id': other_id}, owner['access'])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.get('/api/v1/admin/auth/me', other['access']).status_code, 200)

    def test_auth_routes_reject_missing_internal_secret(self):
        self.assertEqual(self.post('/api/v1/admin/auth/login',
                                   {'username': 'owner', 'password': 'test-password'}, internal=False).status_code, 403)
        self.assertEqual(self.get('/api/v1/admin/auth/security', self.login()['access'], internal=False).status_code, 403)

    def test_code_attempts_are_budgeted(self):
        data = self.enroll()
        for _ in range(settings.ADMIN_TOTP_ATTEMPT_LIMIT):
            self.assertEqual(self.login_response(code='000000').status_code, 403)
        self.assertEqual(self.login_response(code=current_code(data['secret'])).status_code, 429)


class DeploymentSecurityCheckTests(TestCase):
    @override_settings(
        DEBUG=False, SECRET_KEY='deployment-check-secret-with-at-least-32-chars',
        JWT_SIGNING_KEY='deployment-check-jwt-with-at-least-32-chars',
        INTERNAL_AUTH_SECRET='deployment-check-internal-with-32-chars',
        ALLOWED_HOSTS=['example.com'], CSRF_TRUSTED_ORIGINS=['https://example.com'],
        SECURE_SSL_REDIRECT=True, SESSION_COOKIE_SECURE=True, CSRF_COOKIE_SECURE=True,
        SESSION_COOKIE_HTTPONLY=True, CSRF_COOKIE_HTTPONLY=True,
        SECURE_HSTS_SECONDS=31536000, SECURE_HSTS_INCLUDE_SUBDOMAINS=True,
        TRUST_X_FORWARDED_PROTO=True, ANALYTICS_ENABLED=False,
    )
    def test_secure_production_settings_pass(self):
        self.assertEqual([result for result in production_security_settings() if isinstance(result, Error)], [])

    @override_settings(
        DEBUG=False, SECRET_KEY='deployment-check-secret-with-at-least-32-chars',
        JWT_SIGNING_KEY='', INTERNAL_AUTH_SECRET='deployment-check-internal-with-32-chars',
        ALLOWED_HOSTS=['*'], CSRF_TRUSTED_ORIGINS=['http://example.com'],
        SECURE_SSL_REDIRECT=False, SESSION_COOKIE_SECURE=False, CSRF_COOKIE_SECURE=False,
        SESSION_COOKIE_HTTPONLY=False, CSRF_COOKIE_HTTPONLY=False,
        SECURE_HSTS_SECONDS=0, SECURE_HSTS_INCLUDE_SUBDOMAINS=False,
        TRUST_X_FORWARDED_PROTO=False, ANALYTICS_ENABLED=False,
    )
    def test_unsafe_production_settings_are_rejected(self):
        ids = {result.id for result in production_security_settings() if isinstance(result, Error)}
        self.assertTrue({'core.security.E002', 'core.security.E005', 'core.security.E007',
                         'core.security.E008', 'core.security.E009', 'core.security.E010',
                         'core.security.E011'}.issubset(ids))


@override_settings(CLOUDINARY_CLOUD_NAME='test-cloud', CLOUDINARY_API_KEY='test-key', CLOUDINARY_API_SECRET='test-secret')
class MediaReconciliationTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(username='owner', password='test-password')

    def asset(self, public_id, status='ready'):
        return MediaAsset.objects.create(
            owner=self.user, public_id=public_id, width=10, height=10, format='png', size=10,
            alt='Fixture', checksum=public_id[-32:], upload_status=status,
        )

    def test_offline_dry_run_reports_drift_without_mutation(self):
        valid = self.asset('personal-brand/media/' + 'a' * 32)
        invalid = self.asset('personal-brand/media/not-valid')
        output = io.StringIO()
        call_command('reconcile_media', '--json', stdout=output)
        report = json.loads(output.getvalue())
        self.assertEqual(report['database_assets'], 2)
        self.assertEqual(report['invalid_public_ids'], [invalid.pk])
        self.assertEqual(report['orphan_ready_assets'], [valid.pk, invalid.pk])
        self.assertFalse(report['provider_checked'])
        self.assertEqual(MediaAsset.objects.count(), 2)

    def test_provider_check_is_read_only(self):
        asset = self.asset('personal-brand/media/' + 'b' * 32)
        with patch('cloudinary.api.resources', return_value={'resources': [
            {'public_id': asset.public_id}, {'public_id': 'personal-brand/media/' + 'c' * 32},
        ]}) as mocked:
            output = io.StringIO()
            call_command('reconcile_media', '--json', '--check-provider', stdout=output)
        report = json.loads(output.getvalue())
        self.assertEqual(mocked.call_count, 2)
        self.assertEqual(report['missing_from_provider'], [])
        self.assertEqual(report['unregistered_provider_assets'], ['personal-brand/media/' + 'c' * 32])
        self.assertEqual(MediaAsset.objects.count(), 1)
