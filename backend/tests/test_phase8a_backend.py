"""Phase 8a backend: every API response is marked noindex, nofollow (the website is indexed, not the API)."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Article, Category, SiteProfile
from tests.helpers import publish_site_settings


@override_settings(ALLOWED_HOSTS=['testserver'])
class ApiNoindexTests(SimpleTestCase):
    databases = {'default'}

    def test_public_api_responses_carry_noindex_even_when_not_found(self):
        client = APIClient()
        for path in ['/api/v1/public/homepage', '/api/v1/public/does-not-exist']:
            response = client.get(path)
            self.assertEqual(response.get('X-Robots-Tag'), 'noindex, nofollow', path)

    def test_non_api_responses_are_not_marked(self):
        response = APIClient().get('/health')
        self.assertIsNone(response.get('X-Robots-Tag'))


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class ArticleUpdatedDateTests(TestCase):
    def test_public_article_carries_updated_at(self):
        owner = get_user_model().objects.create_superuser(username='eight-a-owner', password='fixture')
        past = timezone.now() - timedelta(days=3)
        profile = SiteProfile.objects.create(owner=owner, slug='eight-a', display_name='Fixture', status='published', publish_at=past)
        publish_site_settings(profile=profile, status='published', publish_at=past)
        category = Category.objects.create(profile=profile, owner=owner, slug='essays', name='Essays', status='published', publish_at=past)
        Article.objects.create(profile=profile, category=category, owner=owner, author=owner, slug='dated', title='Dated',
                               status='published', publish_at=past)
        data = APIClient().get('/api/v1/public/articles/dated').json()
        self.assertIn('updated_at', data)
        self.assertTrue(data['updated_at'])


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture', PUBLIC_SITE_URL='https://fixture.example')
class DiscoveryImageTests(TestCase):
    def test_discovery_records_carry_an_image_key_and_the_profile_a_latest_update(self):
        owner = get_user_model().objects.create_superuser(username='eight-a-discovery', password='fixture')
        past = timezone.now() - timedelta(days=3)
        profile = SiteProfile.objects.create(owner=owner, slug='eight-a-disco', display_name='Fixture', status='published', publish_at=past)
        publish_site_settings(profile=profile, status='published', publish_at=past)
        category = Category.objects.create(profile=profile, owner=owner, slug='essays', name='Essays', status='published', publish_at=past)
        Article.objects.create(profile=profile, category=category, owner=owner, author=owner, slug='no-cover', title='No cover',
                               status='published', publish_at=past)
        data = APIClient().get('/api/v1/public/discovery/eight-a-disco').json()
        self.assertIn('updated', data['profile'])
        self.assertTrue(data['profile']['updated'])
        article = next(record for record in data['records'] if record['kind'] == 'article')
        self.assertIn('image', article)
        self.assertIsNone(article['image'])
        # R0: the owner is credited by the profile's display name, not the sign-in username.
        self.assertEqual(article['author'], 'Fixture')


@override_settings(ALLOWED_HOSTS=['testserver'])
class ApiRobotsTests(SimpleTestCase):
    def test_api_host_robots_disallows_every_crawler(self):
        response = APIClient().get('/robots.txt')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Content-Type'], 'text/plain; charset=utf-8')
        self.assertEqual(response.content.decode(), 'User-agent: *\nDisallow: /\n')


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PublicAuthorNameTests(TestCase):
    """R0: the byline showed the sign-in username ("By adesina-olagunju")."""

    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner-login', password='fixture')
        past = timezone.now() - timedelta(days=3)
        self.pub = {'status': 'published', 'publish_at': past}
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='author-name', display_name='Ada Owner', **self.pub)
        publish_site_settings(profile=self.profile, **self.pub)
        self.category = Category.objects.create(profile=self.profile, owner=self.owner, slug='essays', name='Essays', **self.pub)

    def article(self, slug, author):
        Article.objects.create(profile=self.profile, category=self.category, owner=self.owner, author=author, slug=slug,
                               title=slug, **self.pub)
        return APIClient().get(f'/api/v1/public/articles/{slug}').json()['author']

    def test_owner_is_shown_by_display_name(self):
        self.assertEqual(self.article('by-owner', self.owner), 'Ada Owner')

    def test_other_author_keeps_full_name_then_username(self):
        guest = get_user_model().objects.create_superuser(username='guest-login', password='fixture',
                                                          first_name='Grace', last_name='Guest')
        self.assertEqual(self.article('by-guest', guest), 'Grace Guest')
        plain = get_user_model().objects.create_superuser(username='plain-login', password='fixture')
        self.assertEqual(self.article('by-plain', plain), 'plain-login')
