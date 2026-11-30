"""Phase 20E delivery reliability and recovery tests.

All provider interactions are mocked. PostgreSQL concurrency tests run only when an explicit
disposable NEWSLETTER_TEST_POSTGRES_URL is supplied; they never use DATABASE_URL.
"""
import io
import os
import threading
import unittest
import urllib.error
import uuid
from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.db import connections
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.exceptions import Throttled
from rest_framework.test import APIRequestFactory

from core.models import (NewsletterCampaign, NewsletterDelivery, NewsletterDeliveryAttempt, NewsletterOutboxMessage,
                         NewsletterSubscriber, NewsletterTestDelivery, NewsletterToken)
from core.newsletter_campaigns import (activate, claim_one, delivery_details, delivery_token, process_claim,
                                       recover_expired, recover_expired_tests, create_test_delivery,
                                       process_test_claim, _finalize)
from core.newsletter_outbox import claim_one as outbox_claim, enqueue, process_claim as outbox_process, \
    recover_expired as outbox_recover, token_for
from core.newsletter_provider import ProviderOutcome, retry_at, send
from core.newsletter_views import SubscribeView, rate_limit


RELIABILITY_SETTINGS = dict(
    ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True, NEWSLETTER_CAMPAIGNS_ENABLED=True,
    NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy',
    NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1', NEWSLETTER_SENDER_NAME='Fixture',
    NEWSLETTER_MAILING_ADDRESS='Fixture address', RESEND_API_KEY='fixture-key',
    DEFAULT_FROM_EMAIL='sender@example.com', NEWSLETTER_MAX_ATTEMPTS=3,
    NEWSLETTER_RETRY_BASE_SECONDS=1, NEWSLETTER_RETRY_MAX_SECONDS=4,
    NEWSLETTER_IDEMPOTENCY_RETENTION_SECONDS=86400, NEWSLETTER_LEASE_SECONDS=30,
)


def provider_response(payload=b'{"id":"fixture"}'):
    response = MagicMock()
    response.__enter__.return_value.read.return_value = payload
    return response


def http_error(status, headers=None):
    return urllib.error.HTTPError('https://api.resend.com/emails', status, 'fixture',
                                  headers or {}, io.BytesIO(b'{}'))


@override_settings(**RELIABILITY_SETTINGS)
class ProviderClassificationTests(TestCase):
    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=provider_response())
    def test_accepted(self, provider):
        outcome = send({'to': ['x@example.com']}, 'key')
        self.assertEqual(outcome, ProviderOutcome('accepted', provider_id='fixture'))
        self.assertEqual(provider.call_args.args[0].get_header('Idempotency-key'), 'key')

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=http_error(429, {'Retry-After': '2'}))
    def test_rate_limited_is_retryable(self, provider):
        outcome = send({}, 'key')
        self.assertEqual(outcome.outcome, 'retry')
        self.assertEqual(outcome.failure_class, 'rate_limited')
        self.assertEqual(outcome.status, 429)
        self.assertIsNotNone(outcome.retry_after)

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=http_error(400))
    def test_ordinary_client_error_is_terminal(self, provider):
        self.assertEqual(send({}, 'key').outcome, 'failed')

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=http_error(409))
    def test_conflict_is_uncertain(self, provider):
        outcome = send({}, 'key')
        self.assertEqual(outcome.outcome, 'uncertain')
        self.assertEqual(outcome.failure_class, 'ambiguous')

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=http_error(500))
    def test_server_error_is_uncertain(self, provider):
        self.assertEqual(send({}, 'key').outcome, 'uncertain')

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=OSError('network'))
    def test_network_error_is_uncertain(self, provider):
        self.assertEqual(send({}, 'key').failure_class, 'ambiguous_transport')

    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=provider_response(b'{}'))
    def test_invalid_response_is_uncertain(self, provider):
        self.assertEqual(send({}, 'key').failure_class, 'invalid_provider_response')

    def test_retry_window_is_bounded(self):
        first = timezone.now() - timedelta(hours=23, minutes=59)
        self.assertIsNotNone(retry_at(1, first))
        first = timezone.now() - timedelta(hours=24, minutes=1)
        self.assertIsNone(retry_at(1, first))
        self.assertIsNone(retry_at(3, timezone.now()))


@override_settings(**RELIABILITY_SETTINGS)
class CampaignReliabilityTests(TestCase):
    def campaign(self, count=1):
        for index in range(count):
            NewsletterSubscriber.objects.create(email=f'person{index}@example.com', status='confirmed')
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Fixture body')
        activate(campaign.pk, count)
        return campaign

    @patch('core.newsletter_provider.urllib.request.urlopen',
           side_effect=[http_error(429, {'Retry-After': '1'}), provider_response()])
    def test_bounded_retry_reuses_idempotency_key(self, provider):
        campaign = self.campaign()
        self.assertEqual(process_claim(*claim_one()), 'retry_scheduled')
        delivery = NewsletterDelivery.objects.get()
        self.assertEqual(delivery.state, 'retry_scheduled')
        self.assertIsNotNone(delivery.next_retry_at)
        delivery.next_retry_at = timezone.now() - timedelta(seconds=1)
        delivery.save(update_fields=['next_retry_at'])
        self.assertEqual(process_claim(*claim_one()), 'accepted')
        keys = [call.args[0].get_header('Idempotency-key') for call in provider.call_args_list]
        self.assertEqual(keys, [f'newsletter-campaign/{campaign.pk}/{delivery.subscriber_id}'] * 2)
        delivery.refresh_from_db()
        self.assertEqual(delivery.attempts, 2)
        self.assertEqual(delivery.state, 'accepted')

    @override_settings(NEWSLETTER_MAX_ATTEMPTS=2)
    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=http_error(429))
    def test_retry_exhaustion_is_terminal(self, provider):
        self.campaign()
        self.assertEqual(process_claim(*claim_one()), 'retry_scheduled')
        delivery = NewsletterDelivery.objects.get()
        delivery.next_retry_at = timezone.now() - timedelta(seconds=1)
        delivery.save(update_fields=['next_retry_at'])
        self.assertEqual(process_claim(*claim_one()), 'failed')
        delivery.refresh_from_db()
        self.assertEqual(delivery.failure_class, 'retry_exhausted')
        self.assertEqual(delivery.attempt_log.count(), 2)
        self.assertIsNone(claim_one())

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=OSError('network'))
    def test_ambiguous_outcome_is_never_auto_retried(self, provider):
        self.campaign()
        self.assertEqual(process_claim(*claim_one()), 'uncertain')
        self.assertIsNone(claim_one())
        self.assertEqual(provider.call_count, 1)

    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=provider_response())
    def test_stale_worker_is_rejected(self, provider):
        self.campaign()
        claim = claim_one()
        pk, old_claim = claim
        NewsletterDelivery.objects.filter(pk=pk).update(claim_id=uuid.uuid4())
        self.assertEqual(process_claim(*claim), 'lost')
        self.assertEqual(_finalize(pk, old_claim, 'accepted'), 'lost')
        provider.assert_not_called()
        self.assertEqual(NewsletterDeliveryAttempt.objects.get(claim_id=old_claim).outcome, 'lost')

    def test_expired_lease_recovery_and_completion(self):
        campaign = self.campaign()
        claim_one()
        NewsletterDelivery.objects.update(lease_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(recover_expired(), 1)
        delivery = NewsletterDelivery.objects.get()
        self.assertEqual(delivery.state, 'uncertain')
        self.assertEqual(delivery.failure_class, 'expired_lease')
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, 'completed')
        self.assertEqual(delivery.attempt_log.get().outcome, 'recovered')

    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=provider_response())
    def test_admin_details_are_privacy_safe(self, provider):
        campaign = self.campaign()
        process_claim(*claim_one())
        details = delivery_details(campaign.pk)
        self.assertEqual(len(details), 1)
        blob = str(details)
        self.assertNotIn('person0@example.com', blob)
        self.assertNotIn(delivery_token(NewsletterDelivery.objects.get().pk), blob)
        self.assertEqual(details[0]['provider_id'], 'fixture')

    @override_settings(NEWSLETTER_TEST_SEND_ENABLED=True, NEWSLETTER_TEST_RECIPIENTS=['approved@example.com'])
    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=OSError('network'))
    def test_interrupted_test_send_stays_uncertain(self, provider):
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Body')
        pk, claim = create_test_delivery(campaign, 'approved@example.com')
        self.assertEqual(process_test_claim(pk, claim), 'uncertain')
        NewsletterTestDelivery.objects.filter(pk=pk).update(state='processing', claim_id=uuid.uuid4(),
            lease_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(recover_expired_tests(), 1)
        self.assertEqual(process_test_claim(pk, claim), 'lost')
        self.assertEqual(NewsletterTestDelivery.objects.get(pk=pk).state, 'uncertain')
        self.assertEqual(provider.call_count, 1)

    @override_settings(NEWSLETTER_TEST_SEND_ENABLED=True, NEWSLETTER_TEST_RECIPIENTS=['approved@example.com'])
    @patch('core.newsletter_provider.urllib.request.urlopen', return_value=provider_response(b'{"id":"test-id"}'))
    def test_test_send_outcomes(self, provider):
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Body')
        pk, claim = create_test_delivery(campaign, 'approved@example.com')
        self.assertEqual(process_test_claim(pk, claim), 'accepted')
        self.assertEqual(NewsletterTestDelivery.objects.get(pk=pk).provider_id, 'test-id')


@override_settings(**RELIABILITY_SETTINGS)
class OutboxReliabilityTests(TestCase):
    def enqueue_confirm(self):
        subscriber = NewsletterSubscriber.objects.create(email='person@example.com', status='pending')
        message = enqueue('confirm', subscriber, token_purpose='confirm', token_days=2)
        return subscriber, message

    @patch('core.newsletter_provider.urllib.request.urlopen',
           side_effect=[http_error(429, {'Retry-After': '1'}), provider_response()])
    def test_retry_and_no_raw_token_persistence(self, provider):
        subscriber, message = self.enqueue_confirm()
        token = token_for(message.pk, 'confirm')
        self.assertNotEqual(NewsletterToken.objects.get().token_hash, token)
        self.assertEqual(outbox_process(*outbox_claim()), 'retry_scheduled')
        message.refresh_from_db()
        message.next_retry_at = timezone.now() - timedelta(seconds=1)
        message.save(update_fields=['next_retry_at'])
        self.assertEqual(outbox_process(*outbox_claim()), 'accepted')
        keys = [call.args[0].get_header('Idempotency-key') for call in provider.call_args_list]
        self.assertEqual(keys, [f'newsletter-outbox/{message.pk}/confirm'] * 2)
        self.assertEqual(NewsletterOutboxMessage.objects.get().state, 'accepted')
        self.assertNotIn(token, str(NewsletterToken.objects.get().token_hash))

    def test_expired_outbox_lease_is_uncertain(self):
        _, message = self.enqueue_confirm()
        outbox_claim()
        NewsletterOutboxMessage.objects.update(lease_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(outbox_recover(), 1)
        message.refresh_from_db()
        self.assertEqual(message.state, 'uncertain')
        self.assertEqual(message.failure_class, 'expired_lease')

    @patch('core.newsletter_provider.urllib.request.urlopen', side_effect=OSError('network'))
    def test_ambiguous_outbox_is_not_retried(self, provider):
        self.enqueue_confirm()
        self.assertEqual(outbox_process(*outbox_claim()), 'uncertain')
        self.assertIsNone(outbox_claim())

    def test_resend_cooldown_and_request_limits(self):
        from django.core.management import call_command
        subscriber = NewsletterSubscriber.objects.create(email='person@example.com', status='pending')
        with override_settings(NEWSLETTER_CONFIRM_RESEND_COOLDOWN_SECONDS=300):
            self.assertIsNotNone(enqueue('resend', subscriber, token_purpose='confirm', token_days=2, cooldown=300))
            self.assertIsNone(enqueue('resend', subscriber, token_purpose='confirm', token_days=2, cooldown=300))
        rate_limit('fixture-shared-budget', 1)
        with self.assertRaises(Throttled):
            rate_limit('fixture-shared-budget', 1)
        output = io.StringIO()
        call_command('process_newsletter_outbox', dry_run=True, stdout=output)
        self.assertIn('dry_run=true', output.getvalue())


if os.environ.get('NEWSLETTER_TEST_POSTGRES_URL') and 'newsletter_pg' in connections:
    class NewsletterPostgresRouter:
        """Route newsletter models to the explicitly supplied disposable PostgreSQL database."""

        def db_for_read(self, model, **hints):
            return 'newsletter_pg' if model._meta.app_label == 'core' else None

        def db_for_write(self, model, **hints):
            return 'newsletter_pg' if model._meta.app_label == 'core' else None

        def allow_relation(self, obj1, obj2, **hints):
            return True

        def allow_migrate(self, db, app_label, model_name=None, **hints):
            return db == 'newsletter_pg'

    @override_settings(**RELIABILITY_SETTINGS, DATABASE_ROUTERS=['tests.test_newsletter_reliability.NewsletterPostgresRouter'])
    class NewsletterPostgresConcurrencyTests(TransactionTestCase):
        databases = {'newsletter_pg'}

        def setUp(self):
            db = 'newsletter_pg'
            NewsletterSubscriber.objects.using(db).create(email='concurrent@example.com', status='confirmed')
            campaign = NewsletterCampaign.objects.using(db).create(subject='Fixture', body='Fixture body')
            activate(campaign.pk, 1, using=db)
            self.db = db

        def tearDown(self):
            super().tearDown()
            connections.close_all()

        def test_claim_one_grants_exactly_one_campaign_worker(self):
            results = []
            barrier = threading.Barrier(2)

            def worker():
                try:
                    connections.close_all()
                    barrier.wait()
                    results.append(claim_one(using=self.db))
                finally:
                    connections.close_all()

            threads = [threading.Thread(target=worker) for _ in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
            self.assertEqual(sum(claim is not None for claim in results), 1)
            delivery = NewsletterDelivery.objects.using(self.db).get()
            self.assertEqual(delivery.state, 'processing')
            self.assertIsNotNone(delivery.claim_id)

        def test_outbox_claim_grants_exactly_one_worker(self):
            subscriber = NewsletterSubscriber.objects.using(self.db).get()
            enqueue('confirm', subscriber, token_purpose='confirm', token_days=2, using=self.db)
            results = []
            barrier = threading.Barrier(2)

            def worker():
                try:
                    connections.close_all()
                    barrier.wait()
                    results.append(outbox_claim(using=self.db))
                finally:
                    connections.close_all()

            threads = [threading.Thread(target=worker) for _ in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
            self.assertEqual(sum(claim is not None for claim in results), 1)
            message = NewsletterOutboxMessage.objects.using(self.db).get()
            self.assertEqual(message.state, 'processing')
            self.assertIsNotNone(message.claim_id)

        @override_settings(NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS=0)
        def test_concurrent_subscriptions_create_one_confirm(self):
            factory = APIRequestFactory()
            results = []
            errors = []
            barrier = threading.Barrier(4)

            def worker():
                try:
                    connections.close_all()
                    barrier.wait()
                    request = factory.post('/api/v1/public/newsletter/subscribe',
                                           {'email': 'race@example.com', 'consent': True}, format='json')
                    results.append(SubscribeView.as_view()(request).status_code)
                except Exception as exc:  # captured so failures are reported with thread context
                    errors.append(exc)
                finally:
                    connections.close_all()

            threads = [threading.Thread(target=worker) for _ in range(4)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
            self.assertEqual(errors, [])
            self.assertEqual(results, [202] * 4)
            self.assertEqual(NewsletterSubscriber.objects.using(self.db).filter(email='race@example.com').count(), 1)
            self.assertEqual(NewsletterOutboxMessage.objects.using(self.db).filter(kind='confirm').count(), 1)
else:
    @override_settings(**RELIABILITY_SETTINGS)
    class NewsletterPostgresConcurrencyTests(TestCase):
        @unittest.skip('Set NEWSLETTER_TEST_POSTGRES_URL to a disposable PostgreSQL database to run concurrency tests.')
        def test_postgresql_claims_are_exclusive(self):
            self.fail('PostgreSQL concurrency tests were skipped.')

        @unittest.skip('Set NEWSLETTER_TEST_POSTGRES_URL to a disposable PostgreSQL database to run concurrency tests.')
        def test_postgresql_concurrent_subscriptions_are_idempotent(self):
            self.fail('PostgreSQL concurrency tests were skipped.')
