from datetime import timedelta
from unittest.mock import patch

from tests.helpers import publish_site_settings
from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from core.models import Article, Category, SiteProfile, SiteSettings


@override_settings(PUBLIC_SITE_URL='https://fixture.example')
class PublicConsistencyTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.owner = get_user_model().objects.create_user(username='consistency-fixture')
        published = {'owner': self.owner, 'status': 'published', 'approved': True,
                     'publish_at': self.now - timedelta(days=1)}
        self.profile = SiteProfile.objects.create(slug='fixture', display_name='Fixture', **published)
        publish_site_settings(profile=self.profile, **published)
        self.category = Category.objects.create(profile=self.profile, slug='fixture', name='Fixture', **published)
        self.article = Article.objects.create(profile=self.profile, category=self.category, author=self.owner,
                                              owner=self.owner, slug='fixture', title='Initial fixture')
        self.clients = (Client(), Client())

    def assert_public(self, expected):
        for client in self.clients:
            detail = client.get('/api/v1/public/articles/fixture')
            listing = client.get('/api/v1/public/articles')
            feed = client.get('/api/v1/public/discovery/fixture')
            search = client.get('/api/v1/public/search', {'q': 'fixture'})
            self.assertEqual(detail.status_code, 200 if expected else 404)
            for response in (listing, feed, search):
                self.assertIn('no-store', response.headers.get('Cache-Control', ''))
            for response in (listing, feed):
                self.assertEqual('Initial fixture' in str(response.json()), expected)

    def test_publication_edit_and_unpublish_between_two_clients(self):
        self.assert_public(False)
        self.article.status = 'published'
        self.article.approved = True
        self.article.publish_at = self.now - timedelta(seconds=1)
        self.article.save()
        self.assert_public(True)
        self.article.title = 'Edited fixture'
        self.article.save()
        for client in self.clients:
            self.assertEqual(client.get('/api/v1/public/articles/fixture').json()['title'], 'Edited fixture')
            self.assertIn('Edited fixture', str(client.get('/api/v1/public/discovery/fixture').json()))
        self.article.status = 'archived'
        self.article.save()
        for client in self.clients:
            self.assertEqual(client.get('/api/v1/public/articles/fixture').status_code, 404)
            self.assertNotIn('Edited fixture', str(client.get('/api/v1/public/discovery/fixture').json()))

    def test_scheduled_visibility_without_worker(self):
        self.article.status = 'published'
        self.article.approved = True
        self.article.publish_at = self.now + timedelta(minutes=5)
        self.article.save()
        with patch('django.utils.timezone.now', return_value=self.now):
            self.assert_public(False)
        with patch('django.utils.timezone.now', return_value=self.now + timedelta(minutes=6)):
            self.assert_public(True)
