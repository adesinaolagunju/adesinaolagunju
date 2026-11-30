from django.db import IntegrityError, transaction
from django.test import TestCase

from core.models import NewsletterCampaign, NewsletterDelivery, NewsletterSubscriber


class NewsletterFoundationTests(TestCase):
    def test_default_states_and_unique_recipient_delivery(self):
        subscriber = NewsletterSubscriber.objects.create(email='fixture@example.com')
        campaign = NewsletterCampaign.objects.create(subject='Fixture', body='Fixture')
        self.assertEqual(subscriber.status, 'pending')
        self.assertEqual(campaign.status, 'draft')
        NewsletterDelivery.objects.create(campaign=campaign, subscriber=subscriber)
        with self.assertRaises(IntegrityError), transaction.atomic():
            NewsletterDelivery.objects.create(campaign=campaign, subscriber=subscriber)
