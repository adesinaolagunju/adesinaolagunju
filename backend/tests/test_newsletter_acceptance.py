"""Phase 20H acceptance regressions for previously unverified failure paths."""
import hashlib
import io
import urllib.error
from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.models import (AdminSession, NewsletterCampaign, NewsletterOutboxMessage, NewsletterSubscriber,
                         NewsletterSuppression, NewsletterToken)
from core.newsletter_outbox import token_for
from core.newsletter_provider import send


def response(payload=b'{"id":"fixture"}'):
    value = MagicMock()
    value.__enter__.return_value.read.return_value = payload
    return value


def http_error(status):
    return urllib.error.HTTPError('https://api.resend.com/emails', status, 'fixture', {}, io.BytesIO(b'{}'))


@override_settings(ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True, NEWSLETTER_CAMPAIGNS_ENABLED=True,
                   NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy',
                   NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1', NEWSLETTER_SENDER_NAME='Fixture',
                   NEWSLETTER_MAILING_ADDRESS='Fixture address', RESEND_API_KEY='fixture-key',
                   DEFAULT_FROM_EMAIL='sender@example.com', NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS=0)
class NewsletterAcceptanceTests(TestCase):
    def post(self, action, data):
        return self.client.post('/api/v1/public/newsletter/' + action, data, content_type='application/json')

    def drain(self):
        call_command('process_newsletter_outbox', batch_size=10, max_batches=2, stdout=io.StringIO())

    def confirm_token(self, kind='confirm'):
        message = NewsletterOutboxMessage.objects.filter(kind=kind).order_by('pk').last()
        raw = token_for(message.pk, 'confirm')
        self.assertTrue(NewsletterToken.objects.filter(token_hash=hashlib.sha256(raw.encode()).hexdigest()).exists())
        return raw

    def admin_headers(self):
        owner = get_user_model().objects.create_superuser(username='acceptance-owner', password='fixture')
        session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
        return {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def test_public_status_endpoint_matches_backend_validation(self):
        result = self.client.get('/api/v1/public/newsletter/status')
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {'available': True})
        self.assertIn('no-store', result['Cache-Control'])
        with override_settings(RESEND_API_KEY=''):
            self.assertEqual(self.client.get('/api/v1/public/newsletter/status').json(), {'available': False})

    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=response())
    def test_rapid_duplicate_subscriptions_create_one_subscriber_and_one_confirm(self, provider):
        for _ in range(4):
            self.assertEqual(self.post('subscribe', {'email': 'Dup@example.com', 'consent': True}).status_code, 202)
        self.assertEqual(NewsletterSubscriber.objects.count(), 1)
        self.assertEqual(NewsletterOutboxMessage.objects.filter(kind='confirm').count(), 1)
        self.drain()
        self.assertEqual(provider.call_count, 1)

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=http_error(400))
    def test_definitive_confirmation_rejection_is_terminal(self, provider):
        self.assertEqual(self.post('subscribe', {'email': 'reject@example.com', 'consent': True}).status_code, 202)
        self.drain()
        message = NewsletterOutboxMessage.objects.get()
        self.assertEqual(message.state, 'failed')
        self.assertEqual(message.failure_class, 'provider_rejected')
        self.assertEqual(message.provider_status, 400)
        self.assertEqual(NewsletterSubscriber.objects.get().status, 'pending')
        self.drain()
        self.assertEqual(provider.call_count, 1)

    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=response())
    def test_resend_endpoint_rotates_confirmation_link_without_revealing_status(self, provider):
        self.assertEqual(self.post('subscribe', {'email': 'resend@example.com', 'consent': True}).status_code, 202)
        self.drain()
        original = self.confirm_token()
        self.assertEqual(self.post('resend', {'email': 'RESEND@example.com'}).status_code, 202)
        self.assertEqual(NewsletterOutboxMessage.objects.filter(kind='resend').count(), 1)
        self.drain()
        rotated = self.confirm_token('resend')
        self.assertNotEqual(original, rotated)
        self.assertEqual(self.post('confirm', {'token': original}).status_code, 400)
        self.assertEqual(self.post('confirm', {'token': rotated}).status_code, 200)

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=TimeoutError('timed out'))
    def test_provider_timeout_is_uncertain_and_bounded(self, provider):
        outcome = send({'to': ['timeout@example.com']}, 'fixture-key')
        self.assertEqual(outcome.outcome, 'uncertain')
        self.assertEqual(outcome.failure_class, 'ambiguous_transport')
        self.assertEqual(provider.call_args.kwargs['timeout'], 10)

    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=response())
    def test_invalid_expired_and_one_click_unsubscribe_tokens_are_rejected(self, provider):
        subscriber = NewsletterSubscriber.objects.create(email='links@example.com', status='confirmed')
        NewsletterOutboxMessage.objects.create(subscriber=subscriber, recipient_hash='fixture',
                                               token_purpose='unsubscribe', token_days=365)
        message = NewsletterOutboxMessage.objects.get()
        raw = token_for(message.pk, 'unsubscribe')
        NewsletterToken.objects.create(subscriber=subscriber, purpose='unsubscribe',
                                       token_hash=hashlib.sha256(raw.encode()).hexdigest(),
                                       expires_at=timezone.now() + timedelta(days=1))
        self.assertEqual(self.post('unsubscribe', {'token': 'A' * 43}).status_code, 400)
        NewsletterToken.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.post('unsubscribe', {'token': raw}).status_code, 400)
        one_click = '/api/v1/public/newsletter/one-click/'
        self.assertEqual(self.client.post(one_click + 'B' * 43, 'List-Unsubscribe=One-Click',
            content_type='application/x-www-form-urlencoded').status_code, 400)
        NewsletterToken.objects.update(expires_at=timezone.now() + timedelta(days=1))
        self.assertEqual(self.client.post(one_click + raw, 'List-Unsubscribe=One-Click',
            content_type='application/x-www-form-urlencoded').status_code, 200)
        subscriber.refresh_from_db()
        self.assertEqual(subscriber.status, 'unsubscribed')
        self.assertTrue(NewsletterSuppression.objects.filter(email=subscriber.email, reason='unsubscribe').exists())

    def test_pause_resume_and_archive_require_confirmation_and_valid_state(self):
        headers = self.admin_headers()
        draft = NewsletterCampaign.objects.create(title='Draft', subject='Draft', body='Draft body')
        sending = NewsletterCampaign.objects.create(title='Sending', subject='Sending', body='Sending body', status='sending')
        path = '/api/v1/admin/newsletter/campaigns/{}/action'
        denied = self.client.post(path.format(draft.pk), {'action': 'archive'}, content_type='application/json', **headers)
        self.assertEqual(denied.status_code, 400)
        self.assertEqual(self.client.post(path.format(draft.pk), {'action': 'archive', 'confirm': True},
            content_type='application/json', **headers).json()['status'], 'archived')
        self.assertEqual(self.client.post(path.format(sending.pk), {'action': 'pause', 'confirm': True},
            content_type='application/json', **headers).json()['status'], 'paused')
        self.assertEqual(self.client.post(path.format(sending.pk), {'action': 'resume', 'confirm': True},
            content_type='application/json', **headers).json()['status'], 'sending')
        conflict = self.client.post(path.format(sending.pk), {'action': 'resume', 'confirm': True},
            content_type='application/json', **headers)
        self.assertEqual(conflict.status_code, 409)

    def test_duplicate_activation_cannot_queue_a_second_delivery_set(self):
        headers = self.admin_headers()
        NewsletterSubscriber.objects.create(email='activate@example.com', status='confirmed')
        campaign = NewsletterCampaign.objects.create(title='Activate', subject='Activate', body='Activate body')
        path = '/api/v1/admin/newsletter/campaigns/{}/action'.format(campaign.pk)
        first = self.client.post(path, {'action': 'activate', 'recipient_count': 1, 'confirm': True},
            content_type='application/json', **headers)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()['queued'], 1)
        duplicate = self.client.post(path, {'action': 'activate', 'recipient_count': 1, 'confirm': True},
            content_type='application/json', **headers)
        self.assertEqual(duplicate.status_code, 409)
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, 'sending')
        self.assertEqual(campaign.deliveries.count(), 1)
