import io
import json
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.models import (AdminSession, NewsletterCampaign, NewsletterDelivery, NewsletterOutboxMessage,
                         NewsletterSubscriber, NewsletterSuppression)
from core.newsletter_campaigns import activate, claim_one, process_claim, recover_expired
from core.newsletter_views import csv_safe


@override_settings(ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True, NEWSLETTER_CAMPAIGNS_ENABLED=True,
                   NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy',
                   NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1',
                    NEWSLETTER_SENDER_NAME='Fixture', NEWSLETTER_MAILING_ADDRESS='Fixture address',
                   RESEND_API_KEY='fixture-key', DEFAULT_FROM_EMAIL='sender@example.com')
class NewsletterOperationsTests(TestCase):
    def setUp(self):
        owner = get_user_model().objects.create_superuser(username='fixture-owner', password='fixture')
        session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
        self.auth = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                     'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def test_subscriber_filter_pagination_export_and_delete(self):
        for i in range(30):
            NewsletterSubscriber.objects.create(email=f'person{i}@example.com', status='confirmed' if i < 10 else 'pending')
        path = '/api/v1/admin/newsletter/subscribers'
        data = self.client.get(path + '?status=pending&page=1', **self.auth).json()
        self.assertEqual(data['filtered_count'], 20)
        self.assertEqual(data['counts']['confirmed'], 10)
        self.assertEqual(len(self.client.get(path + '?page=2', **self.auth).json()['results']), 5)
        self.assertEqual(self.client.get(path + '?search=person29', **self.auth).json()['filtered_count'], 1)
        self.assertEqual(self.client.get(path + '/export').status_code, 403)
        export = self.client.get(path + '/export', **self.auth)
        self.assertEqual(export.status_code, 200)
        self.assertIn('private', export['Cache-Control'])
        self.assertEqual(csv_safe(' =SUM(1,2)'), "' =SUM(1,2)")
        item = NewsletterSubscriber.objects.get(email='person1@example.com')
        NewsletterSuppression.objects.create(email=item.email, reason='unsubscribe')
        response = self.client.delete(f'{path}/{item.pk}', {'confirm': True}, content_type='application/json', **self.auth)
        self.assertEqual(response.status_code, 204)
        self.assertTrue(NewsletterSuppression.objects.filter(email='person1@example.com', reason='privacy').exists())

    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_activation_delivery_suppression_and_no_duplicate(self, provider):
        provider.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture"}')
        a = NewsletterSubscriber.objects.create(email='a@example.com', status='confirmed')
        b = NewsletterSubscriber.objects.create(email='b@example.com', status='confirmed')
        NewsletterSubscriber.objects.create(email='pending@example.com')
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Hello <script>unsafe</script>')
        self.assertEqual(activate(campaign.pk, 2), 2)
        with self.assertRaises(ValueError):
            activate(campaign.pk, 2)
        NewsletterSuppression.objects.create(email=b.email, reason='complaint')
        outcomes = {}
        for _ in range(2):
            claim = claim_one()
            self.assertIsNotNone(claim)
            subscriber_id = NewsletterDelivery.objects.get(pk=claim[0]).subscriber_id
            outcomes[subscriber_id] = process_claim(*claim)
        self.assertEqual(outcomes, {a.pk: 'accepted', b.pk: 'skipped'})
        self.assertIsNone(claim_one())
        self.assertEqual(provider.call_count, 1)
        request = provider.call_args.args[0]
        self.assertEqual(request.get_header('Idempotency-key'), f'newsletter-campaign/{campaign.pk}/{a.pk}')
        self.assertNotIn('<script>', json.loads(request.data)['html'])
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, 'completed')

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=OSError('ambiguous'))
    def test_ambiguous_and_expired_claim_are_not_retried(self, provider):
        NewsletterSubscriber.objects.create(email='a@example.com', status='confirmed')
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Fixture')
        activate(campaign.pk, 1)
        self.assertEqual(process_claim(*claim_one()), 'uncertain')
        self.assertIsNone(claim_one())
        delivery = NewsletterDelivery.objects.get()
        delivery.state = 'processing'
        delivery.lease_until = timezone.now() - timedelta(minutes=1)
        delivery.save()
        self.assertEqual(recover_expired(), 1)
        delivery.refresh_from_db()
        self.assertEqual(delivery.state, 'uncertain')

    @override_settings(NEWSLETTER_CAMPAIGNS_ENABLED=False)
    def test_disabled_command_and_activation(self):
        NewsletterSubscriber.objects.create(email='a@example.com', status='confirmed')
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Fixture')
        with self.assertRaises(ValueError):
            activate(campaign.pk, 1)
        output = io.StringIO()
        call_command('process_newsletter_campaigns', dry_run=True, stdout=output)
        self.assertIn('dry_run=true', output.getvalue())

    @override_settings(NEWSLETTER_TEST_SEND_ENABLED=True, NEWSLETTER_TEST_RECIPIENTS=['approved@example.com'])
    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_campaign_preview_test_send_and_cancel(self, provider):
        provider.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture-test"}')
        NewsletterSubscriber.objects.create(email='subscriber@example.com', status='confirmed')
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Fixture body')
        path = f'/api/v1/admin/newsletter/campaigns/{campaign.pk}/action'
        self.assertEqual(self.client.get(path).status_code, 403)
        preview = self.client.get(path, **self.auth).json()
        self.assertEqual(preview['recipient_count'], 1)
        self.assertIn('Fixture body', preview['preview']['html'])
        denied = self.client.post(path, {'action': 'test', 'recipient': 'other@example.com', 'confirm': True},
                                  content_type='application/json', **self.auth)
        self.assertEqual(denied.status_code, 409)
        result = self.client.post(path, {'action': 'test', 'recipient': 'approved@example.com', 'confirm': True},
                                  content_type='application/json', **self.auth)
        self.assertEqual(result.json()['state'], 'accepted')
        provider.assert_called_once()
        self.assertTrue(json.loads(provider.call_args.args[0].data)['subject'].startswith('[TEST]'))
        self.assertEqual(self.client.post(path, {'action': 'activate', 'recipient_count': 1}, content_type='application/json', **self.auth).status_code, 400)
        self.assertEqual(self.client.post(path, {'action': 'activate', 'recipient_count': 1, 'confirm': True}, content_type='application/json', **self.auth).status_code, 200)
        self.assertEqual(self.client.post(path, {'action': 'cancel', 'confirm': True}, content_type='application/json', **self.auth).status_code, 200)
        self.assertEqual(campaign.deliveries.get().state, 'cancelled')

    @override_settings(NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1')
    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_unsubscribe_replacement_is_generic(self, provider):
        provider.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture"}')
        NewsletterSubscriber.objects.create(email='subscriber@example.com', status='confirmed')
        path = '/api/v1/public/newsletter/replacement'
        for email in ('subscriber@example.com', 'unknown@example.com'):
            response = self.client.post(path, {'email': email}, content_type='application/json')
            self.assertEqual(response.status_code, 202)
            self.assertEqual(response.json(), {'accepted': True})
        call_command('process_newsletter_outbox', batch_size=10, max_batches=2, stdout=io.StringIO())
        self.assertEqual(provider.call_count, 1)
        self.assertEqual(NewsletterOutboxMessage.objects.get().state, 'accepted')
