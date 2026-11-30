import io
import json
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import urlsplit

from django.test import TestCase, override_settings
from django.utils import timezone
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.exceptions import Throttled

from core.authentication import issue_token
from core.models import (AdminSession, NewsletterOutboxMessage, NewsletterSubscriber,
                         NewsletterSuppression, NewsletterToken)
from core.newsletter_outbox import token_for
from core.newsletter_views import rate_limit


@override_settings(ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True,
                   NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy',
                   NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1', NEWSLETTER_SENDER_NAME='Fixture',
                   NEWSLETTER_MAILING_ADDRESS='Fixture address', RESEND_API_KEY='fixture-key',
                   DEFAULT_FROM_EMAIL='sender@example.com')
class NewsletterSubscriptionTests(TestCase):
    def post(self, action, data):
        return self.client.post('/api/v1/public/newsletter/' + action, data, content_type='application/json')

    def drain(self):
        call_command('process_newsletter_outbox', batch_size=10, max_batches=2, stdout=io.StringIO())

    @override_settings(NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS=0)
    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_opt_in_unsubscribe_and_resubscribe(self, provider):
        provider.return_value.__enter__.return_value.read.return_value = b'{"id":"fixture"}'
        self.assertEqual(self.post('subscribe', {'email': 'Visitor@Example.com', 'consent': True}).status_code, 202)
        subscriber = NewsletterSubscriber.objects.get()
        self.assertEqual(subscriber.email, 'visitor@example.com')
        self.assertEqual(subscriber.status, 'pending')
        self.assertEqual(subscriber.privacy_policy_version, 'fixture-v1')
        self.assertEqual(NewsletterOutboxMessage.objects.get().kind, 'confirm')
        self.drain()
        payload = json.loads(provider.call_args.args[0].data)
        token = urlsplit(payload['text'].splitlines()[-1]).fragment
        self.assertNotEqual(NewsletterToken.objects.get().token_hash, token)
        self.assertEqual(self.post('confirm', {'token': token}).status_code, 200)
        self.drain()
        self.assertEqual([(row.kind, row.state) for row in NewsletterOutboxMessage.objects.all()],
                         [('confirm', 'accepted'), ('welcome', 'accepted')])
        self.assertEqual(self.post('confirm', {'token': token}).status_code, 400)
        subscriber.refresh_from_db()
        self.assertEqual(subscriber.status, 'confirmed')
        self.assertEqual(NewsletterOutboxMessage.objects.filter(kind='welcome', state='accepted').count(), 1)
        welcome = NewsletterOutboxMessage.objects.get(kind='welcome')
        unsubscribe = token_for(welcome.pk, 'unsubscribe')
        self.assertEqual(self.post('unsubscribe', {'token': unsubscribe}).status_code, 200)
        self.assertTrue(NewsletterSuppression.objects.filter(email=subscriber.email).exists())
        self.assertEqual(self.post('subscribe', {'email': 'VISITOR@example.com', 'consent': True}).status_code, 202)
        self.drain()
        token = urlsplit(json.loads(provider.call_args.args[0].data)['text'].splitlines()[-1]).fragment
        self.assertEqual(self.post('confirm', {'token': token}).status_code, 200)
        self.assertFalse(NewsletterSuppression.objects.filter(email=subscriber.email).exists())
        self.assertEqual(NewsletterSubscriber.objects.count(), 1)

    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_validation_expiry_and_suppression(self, provider):
        provider.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture"}')
        self.assertEqual(self.post('subscribe', {'email': 'invalid', 'consent': True}).status_code, 400)
        self.assertEqual(self.post('subscribe', {'email': 'x@example.com', 'consent': False}).status_code, 400)
        self.post('subscribe', {'email': 'x@example.com', 'consent': True})
        self.drain()
        token = urlsplit(json.loads(provider.call_args.args[0].data)['text'].splitlines()[-1]).fragment
        NewsletterToken.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.post('confirm', {'token': token}).status_code, 400)
        NewsletterSuppression.objects.create(email='blocked@example.com', reason='complaint')
        calls = provider.call_count
        self.assertEqual(self.post('subscribe', {'email': 'blocked@example.com', 'consent': True}).status_code, 202)
        self.drain()
        self.assertEqual(provider.call_count, calls)
        self.assertEqual(self.client.get('/api/v1/admin/newsletter/subscribers').status_code, 403)

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=OSError('fixture failure'))
    def test_provider_failure_does_not_confirm(self, provider):
        self.assertEqual(self.post('subscribe', {'email': 'x@example.com', 'consent': True}).status_code, 202)
        self.assertEqual(NewsletterSubscriber.objects.get().status, 'pending')
        self.drain()
        message = NewsletterOutboxMessage.objects.get()
        self.assertEqual(message.state, 'uncertain')
        self.assertEqual(message.failure_class, 'ambiguous_transport')

    def test_protected_campaign_drafts(self):
        path = '/api/v1/admin/newsletter/campaigns'
        self.assertEqual(self.client.get(path).status_code, 403)
        owner = get_user_model().objects.create_superuser(username='newsletter-owner', password='fixture')
        session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        result = self.client.post(path, {'subject': 'Fixture', 'body': 'Draft text'}, content_type='application/json', **headers)
        self.assertEqual(result.status_code, 201)
        pk = result.json()['id']
        result = self.client.patch(f'{path}/{pk}', {'subject': 'Updated', 'body': 'Updated text'}, content_type='application/json', **headers)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(self.client.get(path, **headers).json()['results'][0]['subject'], 'Updated')

    @override_settings(NEWSLETTER_ENABLED=False)
    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_disabled_by_default(self, provider):
        self.assertEqual(self.post('subscribe', {'email': 'x@example.com', 'consent': True}).status_code, 503)
        provider.assert_not_called()

    def test_shared_rate_budget(self):
        rate_limit('fixture', 1)
        with self.assertRaises(Throttled):
            rate_limit('fixture', 1)
