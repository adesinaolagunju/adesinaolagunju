"""Phase 20G — real-data endpoints for the newsletter Studio workspace."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.models import (AdminSession, NewsletterCampaign, NewsletterDelivery, NewsletterDeliveryAttempt,
                         NewsletterSubscriber, NewsletterSuppression, NewsletterTestDelivery)


PRIVACY_SETTINGS = dict(
    ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True, NEWSLETTER_CAMPAIGNS_ENABLED=True,
    NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy',
    NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1', NEWSLETTER_SENDER_NAME='Fixture',
    NEWSLETTER_MAILING_ADDRESS='Fixture address', RESEND_API_KEY='fixture-secret-key',
    DEFAULT_FROM_EMAIL='sender@example.com',
)


@override_settings(**PRIVACY_SETTINGS)
class NewsletterStudioTests(TestCase):
    def setUp(self):
        owner = get_user_model().objects.create_superuser(username='studio-owner', password='fixture')
        session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def get(self, path):
        return self.client.get('/api/v1/admin/newsletter/' + path, **self.headers)

    def post(self, path, data):
        return self.client.post('/api/v1/admin/newsletter/' + path, data,
                                content_type='application/json', **self.headers)

    def delete(self, path, data=None):
        return self.client.delete('/api/v1/admin/newsletter/' + path, data or {},
                                  content_type='application/json', **self.headers)

    def test_overview_uses_real_aggregates_only(self):
        confirmed = NewsletterSubscriber.objects.create(email='a@example.com', status='confirmed')
        NewsletterSubscriber.objects.create(email='b@example.com', status='pending')
        campaign = NewsletterCampaign.objects.create(subject='S', body='B', status='sending')
        NewsletterDelivery.objects.create(campaign=campaign, subscriber=confirmed, state='accepted')
        NewsletterDelivery.objects.create(campaign=campaign, subscriber=NewsletterSubscriber.objects.create(
            email='c@example.com', status='confirmed'), state='uncertain')
        response = self.get('overview')
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['subscribers'], {'total': 3, 'confirmed': 2, 'pending': 1,
                                               'unsubscribed': 0, 'suppressed': 0})
        self.assertEqual(body['campaigns']['total'], 1)
        self.assertEqual(body['deliveries']['provider_accepted'], 1)
        self.assertEqual(body['deliveries']['uncertain'], 1)
        self.assertIn('does not confirm inbox delivery', body['note'])
        self.assertEqual(body['growth'][-1]['new'], 3)
        self.assertEqual(body['growth'][-1]['total'], 3)

    def test_campaign_list_and_detail_expose_real_progress(self):
        campaign = NewsletterCampaign.objects.create(title='Edition', subject='S', body='B')
        subscriber = NewsletterSubscriber.objects.create(email='progress@example.com', status='confirmed')
        NewsletterDelivery.objects.create(campaign=campaign, subscriber=subscriber, state='accepted')
        listing = self.get('campaigns').json()['results'][0]
        detail = self.get(f'campaigns/{campaign.pk}').json()
        for body in (listing, detail):
            self.assertEqual(body['title'], 'Edition')
            self.assertEqual(body['recipient_count'], 1)
            self.assertEqual(body['deliveries']['accepted'], 1)
        self.assertEqual(self.client.get(f'/api/v1/admin/newsletter/campaigns/{campaign.pk}').status_code, 403)

    def test_new_admin_endpoints_require_authentication(self):
        for path in ('overview', 'suppressions', 'config', 'deliveries'):
            self.assertEqual(self.client.get('/api/v1/admin/newsletter/' + path).status_code, 403)
        self.assertEqual(self.client.post('/api/v1/admin/newsletter/suppressions', {},
                                          content_type='application/json').status_code, 403)

    def test_suppression_list_filters_and_admin_controls(self):
        NewsletterSuppression.objects.create(email='unsubscribe@example.com', reason='unsubscribe')
        NewsletterSuppression.objects.create(email='admin@example.com', reason='admin')
        body = self.get('suppressions').json()
        self.assertEqual(body['filtered_count'], 2)
        self.assertEqual(self.get('suppressions?reason=admin').json()['filtered_count'], 1)
        self.assertEqual(self.get('suppressions?search=UNSUB').json()['filtered_count'], 1)
        subscriber = NewsletterSubscriber.objects.create(email='new@example.com', status='confirmed')
        created = self.post('suppressions', {'email': 'new@example.com', 'confirm': True})
        self.assertEqual(created.status_code, 200)
        self.assertTrue(NewsletterSuppression.objects.filter(email='new@example.com', reason='admin').exists())
        subscriber.refresh_from_db()
        self.assertEqual(subscriber.status, 'unsubscribed')
        admin_id = NewsletterSuppression.objects.get(email='admin@example.com').pk
        self.assertEqual(self.delete(f'suppressions/{admin_id}', {'confirm': True}).status_code, 204)
        protected_id = NewsletterSuppression.objects.get(email='unsubscribe@example.com').pk
        self.assertEqual(self.delete(f'suppressions/{protected_id}', {'confirm': True}).status_code, 409)
        self.assertTrue(NewsletterSuppression.objects.filter(pk=protected_id).exists())
        self.assertEqual(self.post('suppressions', {'email': 'new@example.com'}).status_code, 400)

    def test_config_reports_status_without_values_and_suggests_setup(self):
        body = self.get('config').json()
        self.assertTrue(body['subscription_available'])
        self.assertTrue(body['campaigns_available'])
        self.assertFalse(body['test_send_available'])
        self.assertNotIn('fixture-secret-key', str(body))
        self.assertNotIn('sender@example.com', str(body))
        self.assertEqual(body['errors'], [])
        with override_settings(**{**PRIVACY_SETTINGS, 'NEWSLETTER_ENABLED': False,
                                  'NEWSLETTER_SENDER_NAME': '', 'RESEND_API_KEY': ''}):
            body = self.get('config').json()
            self.assertFalse(body['subscription_available'])
            self.assertIn('disabled', body['errors'])
            self.assertTrue(any('NEWSLETTER_ENABLED' in line for line in body['instructions']))
            self.assertFalse(body['provider_key_present'])

    def test_deliveries_search_counts_and_attempt_details(self):
        campaign = NewsletterCampaign.objects.create(subject='S', body='B', title='Edition', status='sending')
        subscriber = NewsletterSubscriber.objects.create(email='searchable@example.com', status='confirmed')
        delivery = NewsletterDelivery.objects.create(campaign=campaign, subscriber=subscriber, state='failed',
            failure_class='provider_rejected', provider_status=422, provider_id='reject-1',
            first_attempted_at=timezone.now(), attempts=1)
        NewsletterDeliveryAttempt.objects.create(delivery=delivery, claim_id='11111111-1111-1111-1111-111111111111',
            outcome='failed', failure_class='provider_rejected', provider_status=422)
        body = self.get('deliveries?search=SEARCHABLE').json()
        self.assertEqual(body['filtered_count'], 1)
        row = body['results'][0]
        self.assertEqual(row['campaign_title'], 'Edition')
        self.assertEqual(row['campaign_status'], 'sending')
        self.assertEqual(row['subscriber_email'], 'searchable@example.com')
        self.assertTrue(row['retry_allowed'])
        self.assertEqual(row['attempt_log'][0]['outcome'], 'failed')
        self.assertEqual(self.get('deliveries?state=uncertain').json()['filtered_count'], 0)
        self.assertEqual(self.get('deliveries?page=9').status_code, 400)

    def test_manual_retry_is_conservative(self):
        campaign = NewsletterCampaign.objects.create(subject='S', body='B', status='sending')
        subscriber = NewsletterSubscriber.objects.create(email='retry@example.com', status='confirmed')
        safe = NewsletterDelivery.objects.create(campaign=campaign, subscriber=subscriber, state='failed',
            failure_class='provider_rejected', attempts=1, first_attempted_at=timezone.now())
        uncertain = NewsletterDelivery.objects.create(campaign=campaign,
            subscriber=NewsletterSubscriber.objects.create(email='uncertain@example.com', status='confirmed'),
            state='uncertain', failure_class='ambiguous', attempts=1, first_attempted_at=timezone.now())
        self.assertEqual(self.post(f'deliveries/{safe.pk}/retry', {'confirm': True}).status_code, 200)
        safe.refresh_from_db()
        self.assertEqual(safe.state, 'retry_scheduled')
        self.assertIsNotNone(safe.next_retry_at)
        response = self.post(f'deliveries/{uncertain.pk}/retry', {'confirm': True})
        self.assertEqual(response.status_code, 409)
        self.assertIn('cannot be retried safely', response.json()['error'])
        uncertain.refresh_from_db()
        self.assertEqual(uncertain.state, 'uncertain')
        self.assertEqual(self.post(f'deliveries/{safe.pk}/retry', {}).status_code, 400)
        stale = NewsletterDelivery.objects.create(campaign=campaign,
            subscriber=NewsletterSubscriber.objects.create(email='stale@example.com', status='confirmed'),
            state='failed', failure_class='provider_rejected', attempts=1,
            first_attempted_at=timezone.now() - timedelta(days=2))
        self.assertEqual(self.post(f'deliveries/{stale.pk}/retry', {'confirm': True}).status_code, 409)
        test = NewsletterTestDelivery.objects.create(campaign=campaign, recipient_hash='a' * 64, state='uncertain')
        self.assertEqual(test.state, 'uncertain')
