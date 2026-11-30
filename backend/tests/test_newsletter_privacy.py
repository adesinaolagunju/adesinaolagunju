"""Phase 20F retention, abuse protection, one-click unsubscribe and privacy tests."""
import io
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import RequestFactory, TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.models import (AdminSession, NewsletterCampaign, NewsletterDelivery, NewsletterOutboxMessage,
                         NewsletterSubscriber, NewsletterSuppression, NewsletterToken)
from core.newsletter_campaigns import activate, process_claim, claim_one
from core.newsletter_config import config_errors, unsubscribe_headers, unsubscribe_url
from core.newsletter_outbox import enqueue, token_for
from core.newsletter_views import client_identifier, configured


PRIVACY_SETTINGS = dict(
    ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True, NEWSLETTER_CAMPAIGNS_ENABLED=True,
    NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy',
    NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1', NEWSLETTER_SENDER_NAME='Fixture',
    NEWSLETTER_MAILING_ADDRESS='Fixture address', RESEND_API_KEY='fixture-key',
    DEFAULT_FROM_EMAIL='sender@example.com', NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS=0,
)
RETENTION_SETTINGS = dict(
    NEWSLETTER_RETENTION_UNCONFIRMED_DAYS=1, NEWSLETTER_RETENTION_TOKEN_DAYS=1,
    NEWSLETTER_RETENTION_OUTBOX_DAYS=1, NEWSLETTER_RETENTION_DELIVERY_DAYS=1,
    NEWSLETTER_RETENTION_AUDIT_DAYS=1, NEWSLETTER_RETENTION_SUPPRESSION_DAYS=0,
)


def old_date(days=10):
    return timezone.now() - timedelta(days=days)


@override_settings(**RETENTION_SETTINGS)
class RetentionTests(TestCase):
    def test_dry_run_counts_without_deleting(self):
        NewsletterSubscriber.objects.create(email='stale@example.com', status='pending')
        NewsletterSubscriber.objects.filter(email='stale@example.com').update(created_at=old_date())
        output = io.StringIO()
        call_command('apply_newsletter_retention', dry_run=True, stdout=output)
        text = output.getvalue()
        self.assertIn('dry_run=true', text)
        self.assertIn('unconfirmed=1', text)
        self.assertEqual(NewsletterSubscriber.objects.count(), 1)
        self.assertFalse(NewsletterSuppression.objects.exists())

    def test_expired_unconfirmed_is_deleted_with_suppression(self):
        row = NewsletterSubscriber.objects.create(email='stale@example.com', status='pending')
        NewsletterSubscriber.objects.filter(pk=row.pk).update(created_at=old_date())
        call_command('apply_newsletter_retention', apply=True, batch_size=1, max_seconds=5, stdout=io.StringIO())
        self.assertFalse(NewsletterSubscriber.objects.filter(pk=row.pk).exists())
        suppression = NewsletterSuppression.objects.get(email='stale@example.com')
        self.assertEqual(suppression.reason, 'privacy')

    def test_delivery_referenced_subscriber_is_anonymized_not_deleted(self):
        row = NewsletterSubscriber.objects.create(email='stale@example.com', status='pending')
        campaign = NewsletterCampaign.objects.create(subject='S', body='B')
        NewsletterDelivery.objects.create(campaign=campaign, subscriber=row)
        NewsletterSubscriber.objects.filter(pk=row.pk).update(created_at=old_date())
        call_command('apply_newsletter_retention', apply=True, stdout=io.StringIO())
        row.refresh_from_db()
        self.assertNotEqual(row.email, 'stale@example.com')
        self.assertEqual(row.status, 'unsubscribed')
        self.assertEqual(row.privacy_policy_version, '')
        self.assertTrue(NewsletterSuppression.objects.filter(email='stale@example.com', reason='privacy').exists())
        self.assertEqual(NewsletterDelivery.objects.count(), 1)

    def test_expired_tokens_outbox_deliveries_and_audits_are_removed(self):
        subscriber = NewsletterSubscriber.objects.create(email='confirmed@example.com', status='confirmed')
        token = NewsletterToken.objects.create(subscriber=subscriber, purpose='confirm', token_hash='a' * 64,
                                               expires_at=timezone.now() + timedelta(days=1))
        NewsletterToken.objects.filter(pk=token.pk).update(created_at=old_date())
        message = enqueue('welcome', subscriber, token_purpose='unsubscribe', token_days=365)
        NewsletterOutboxMessage.objects.filter(pk=message.pk).update(created_at=old_date())
        NewsletterToken.objects.update(created_at=old_date())
        campaign = NewsletterCampaign.objects.create(subject='S', body='B')
        delivery = NewsletterDelivery.objects.create(campaign=campaign, subscriber=subscriber)
        NewsletterDelivery.objects.filter(pk=delivery.pk).update(created_at=old_date())
        call_command('apply_newsletter_retention', apply=True, stdout=io.StringIO())
        self.assertFalse(NewsletterToken.objects.exists())
        self.assertFalse(NewsletterOutboxMessage.objects.exists())
        self.assertFalse(NewsletterDelivery.objects.exists())

    def test_suppression_retention_is_opt_in_and_preserves_active_addresses(self):
        expired = NewsletterSuppression.objects.create(email='gone@example.com', reason='unsubscribe')
        active = NewsletterSuppression.objects.create(email='active@example.com', reason='privacy')
        NewsletterSuppression.objects.update(updated_at=old_date())
        NewsletterSubscriber.objects.create(email='active@example.com', status='confirmed')
        call_command('apply_newsletter_retention', apply=True, stdout=io.StringIO())
        self.assertTrue(NewsletterSuppression.objects.filter(pk=expired.pk).exists())
        with override_settings(NEWSLETTER_RETENTION_SUPPRESSION_DAYS=1):
            call_command('apply_newsletter_retention', apply=True, stdout=io.StringIO())
        self.assertFalse(NewsletterSuppression.objects.filter(pk=expired.pk).exists())
        self.assertTrue(NewsletterSuppression.objects.filter(pk=active.pk).exists())

    def test_command_rejects_conflicting_and_invalid_options(self):
        from django.core.management.base import CommandError
        with self.assertRaises(CommandError):
            call_command('apply_newsletter_retention', dry_run=True, apply=True)
        with self.assertRaises(CommandError):
            call_command('apply_newsletter_retention', batch_size=0)


@override_settings(**PRIVACY_SETTINGS)
class AbuseProtectionTests(TestCase):
    def post(self, action, data):
        return self.client.post('/api/v1/public/newsletter/' + action, data, content_type='application/json')

    def test_forwarded_headers_are_not_trusted(self):
        factory = RequestFactory()
        plain = factory.post('/', REMOTE_ADDR='203.0.113.10')
        spoofed = factory.post('/', REMOTE_ADDR='203.0.113.10',
            HTTP_X_FORWARDED_FOR='198.51.100.9', HTTP_X_FORWARDED_HOST='attacker.example')
        fake_client = factory.post('/', REMOTE_ADDR='203.0.113.10', HTTP_X_NEWSLETTER_CLIENT_ID='x' * 32)
        self.assertEqual(client_identifier(spoofed), client_identifier(plain))
        self.assertEqual(client_identifier(fake_client), client_identifier(plain))
        trusted = factory.post('/', REMOTE_ADDR='203.0.113.10',
            HTTP_X_INTERNAL_AUTH=settings.INTERNAL_AUTH_SECRET, HTTP_X_NEWSLETTER_CLIENT_ID='trusted-client-1234')
        self.assertNotEqual(client_identifier(trusted), client_identifier(plain))

    @override_settings(NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS=300)
    def test_subscribe_and_resend_cooldowns(self):
        self.assertEqual(self.post('subscribe', {'email': 'person@example.com', 'consent': True}).status_code, 202)
        self.assertEqual(self.post('subscribe', {'email': 'person@example.com', 'consent': True}).status_code, 429)
        with override_settings(NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS=0):
            self.assertEqual(self.post('resend', {'email': 'person@example.com'}).status_code, 202)
        self.assertEqual(self.post('resend', {'email': 'person@example.com'}).status_code, 429)

    @override_settings(NEWSLETTER_REPLACEMENT_COOLDOWN_SECONDS=300)
    def test_replacement_cooldown(self):
        NewsletterSubscriber.objects.create(email='person@example.com', status='confirmed')
        self.assertEqual(self.post('replacement', {'email': 'person@example.com'}).status_code, 202)
        self.assertEqual(self.post('replacement', {'email': 'person@example.com'}).status_code, 429)

    @override_settings(NEWSLETTER_TOKEN_VERIFY_LIMIT=2)
    def test_token_verification_is_bounded(self):
        for _ in range(2):
            self.assertEqual(self.post('confirm', {'token': 'a' * 43}).status_code, 400)
        self.assertEqual(self.post('confirm', {'token': 'a' * 43}).status_code, 429)

    def test_config_validation_and_check_command(self):
        self.assertEqual(config_errors(), [])
        output = io.StringIO()
        call_command('check_newsletter_config', stdout=output)
        self.assertIn('newsletter_config=valid', output.getvalue())
        with override_settings(NEWSLETTER_ENABLED=False, RESEND_API_KEY='fixture-key',
                               NEWSLETTER_PRIVACY_URL='http://fixture.example/privacy',
                               NEWSLETTER_SENDER_NAME='', NEWSLETTER_MAILING_ADDRESS='',
                               NEWSLETTER_PRIVACY_POLICY_VERSION=''):
            errors = config_errors()
            self.assertIn('disabled', errors)
            self.assertIn('privacy_url_invalid', errors)
            self.assertIn('privacy_version_missing', errors)
            self.assertIn('sender_name_missing', errors)
            self.assertIn('mailing_address_missing', errors)
            self.assertEqual(self.post('subscribe', {'email': 'person@example.com', 'consent': True}).status_code, 503)
            output = io.StringIO()
            call_command('check_newsletter_config', stdout=output)
            self.assertIn('privacy_url_invalid', output.getvalue())
            self.assertNotIn('fixture-key', output.getvalue())

    def test_public_responses_hide_private_data(self):
        response = self.post('subscribe', {'email': 'person@example.com', 'consent': True})
        self.assertEqual(response.json(), {'accepted': True})
        self.assertNotIn('person@example.com', response.content.decode())
        self.assertEqual(self.client.get('/api/v1/admin/newsletter/outbox').status_code, 403)
        self.assertEqual(self.client.get('/api/v1/admin/newsletter/subscribers').status_code, 403)


@override_settings(**PRIVACY_SETTINGS)
class OneClickUnsubscribeTests(TestCase):
    def setUp(self):
        self.subscriber = NewsletterSubscriber.objects.create(email='person@example.com', status='confirmed')
        self.message = enqueue('welcome', self.subscriber, token_purpose='unsubscribe', token_days=365)
        self.token = token_for(self.message.pk, 'unsubscribe')
        self.path = '/api/v1/public/newsletter/one-click/' + self.token

    def test_headers_are_standards_compatible(self):
        headers = unsubscribe_headers(self.token)
        self.assertEqual(headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click')
        self.assertEqual(headers['List-Unsubscribe'], f'<{unsubscribe_url(self.token)}>')
        self.assertIn(self.token, headers['List-Unsubscribe'])

    def test_get_preview_does_not_unsubscribe(self):
        response = self.client.get(self.path)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['X-Robots-Tag'], 'noindex, nofollow')
        self.assertNotIn(self.token, response.content.decode())
        self.subscriber.refresh_from_db()
        self.assertEqual(self.subscriber.status, 'confirmed')

    def test_intentional_post_unsubscribes_once_and_is_idempotent(self):
        for _ in range(2):
            response = self.client.post(self.path, data='List-Unsubscribe=One-Click',
                                        content_type='application/x-www-form-urlencoded')
            self.assertEqual(response.status_code, 200)
        self.subscriber.refresh_from_db()
        self.assertEqual(self.subscriber.status, 'unsubscribed')
        self.assertTrue(NewsletterSuppression.objects.filter(email=self.subscriber.email, reason='unsubscribe').exists())
        self.assertEqual(NewsletterToken.objects.filter(token_hash=__import__('hashlib').sha256(self.token.encode()).hexdigest(),
            used_at__isnull=True).count(), 0)

    def test_post_requires_form_body_marker(self):
        response = self.client.post(self.path, data={'token': self.token}, content_type='application/json')
        self.assertEqual(response.status_code, 400)
        response = self.client.post(self.path, data='unrelated=value',
                                    content_type='application/x-www-form-urlencoded')
        self.assertEqual(response.status_code, 400)
        self.subscriber.refresh_from_db()
        self.assertEqual(self.subscriber.status, 'confirmed')

    def test_unsubscribe_token_flow_is_shared(self):
        response = self.client.post('/api/v1/public/newsletter/unsubscribe',
                                    {'token': self.token}, content_type='application/json')
        self.assertEqual(response.status_code, 200)
        response = self.client.post(self.path, data='List-Unsubscribe=One-Click',
                                    content_type='application/x-www-form-urlencoded')
        self.assertEqual(response.status_code, 200)

    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_campaign_email_carries_one_click_headers(self, provider):
        provider.return_value.__enter__.return_value.read.return_value = b'{"id":"fixture"}'
        campaign = NewsletterCampaign.objects.create(subject='S', body='B')
        activate(campaign.pk, 1)
        self.assertEqual(process_claim(*claim_one()), 'accepted')
        payload = __import__('json').loads(provider.call_args.args[0].data)
        self.assertEqual(payload['headers']['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click')


@override_settings(**PRIVACY_SETTINGS)
class ExportTests(TestCase):
    def setUp(self):
        owner = get_user_model().objects.create_superuser(username='fixture-owner', password='fixture')
        session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
        self.auth = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                     'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        NewsletterSubscriber.objects.create(email='a@example.com', status='confirmed')
        NewsletterSubscriber.objects.create(email='b@example.com', status='pending')
        NewsletterSubscriber.objects.create(email='owner@example.com', status='confirmed',
                                            privacy_policy_version='=HYPERLINK("http://x")')

    def export(self, query=''):
        response = self.client.get('/api/v1/admin/newsletter/subscribers/export' + query, **self.auth)
        self.assertEqual(response.status_code, 200)
        self.assertIn('private', response['Cache-Control'])
        self.assertTrue(response.streaming)
        return b''.join(response.streaming_content).decode()

    def test_export_applies_current_filters(self):
        body = self.export('?status=confirmed')
        self.assertIn('a@example.com', body)
        self.assertNotIn('b@example.com', body)
        body = self.export('?search=owner')
        self.assertIn('owner@example.com', body)
        self.assertNotIn('a@example.com', body)

    def test_export_preserves_formula_protection_and_row_cap(self):
        body = self.export()
        self.assertIn("'=HYPERLINK", body)
        with override_settings(NEWSLETTER_EXPORT_MAX_ROWS=2):
            body = self.export()
        self.assertEqual(len(body.strip().splitlines()), 3)
