"""Phase 28 query-count regressions for public read paths.

Counts are measured against 20 synthetic records in an isolated test database;
they guard the prefetch/select-related contracts, not production latency.
"""
from datetime import timedelta

from tests.helpers import publish_site_settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from core.content_services import create_profile
from core.models import (Album, Article, Category, GalleryCategory, GalleryEntry, GalleryTag, MediaAsset,
                         SiteProfile, SiteSettings, SocialLink, Tag)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PublicReadQueryBudgetTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='perf-owner', password='fixture')
        self.now = timezone.now()
        self.pub = {'status': 'published', 'approved': True, 'publish_at': self.now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='perf', display_name='Fixture', headline='',
                                      bio='Fixture biography', **self.pub)
        publish_site_settings(owner=self.owner, profile=self.profile, **self.pub)
        self.asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'a' * 32,
            width=10, height=10, format='png', size=100, alt='Fixture', visibility='public',
            checksum='a' * 64, upload_status='ready', resource_type='image')
        self.album = Album.objects.create(owner=self.owner, profile=self.profile, name='Album', slug='album', **self.pub)
        self.category = GalleryCategory.objects.create(owner=self.owner, profile=self.profile, name='Category',
                                                       slug='category', **self.pub)
        self.tag = GalleryTag.objects.create(owner=self.owner, profile=self.profile, name='Tag', slug='tag', **self.pub)
        for index in range(20):
            entry = GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=self.asset,
                album=self.album, category=self.category, title=f'Photo {index}', slug=f'photo-{index}',
                alt='Fixture alt', consent=True, **self.pub)
            entry.tags.add(self.tag)
        article_category = Category.objects.create(owner=self.owner, profile=self.profile, name='Writing',
                                                   slug='writing', **self.pub)
        article_tag = Tag.objects.create(owner=self.owner, profile=self.profile, name='Topic', slug='topic', **self.pub)
        for index in range(20):
            article = Article.objects.create(owner=self.owner, profile=self.profile, author=self.owner,
                category=article_category, title=f'Article {index}', slug=f'article-{index}',
                excerpt='Fixture excerpt', body='Fixture body', **self.pub)
            article.tags.add(article_tag)

    def query_count(self, path):
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get(path)
        self.assertEqual(response.status_code, 200, response.content)
        return len(queries), response.json()

    def test_gallery_list_taxonomy_is_prefetched_without_losing_visibility(self):
        private_album = Album.objects.create(owner=self.owner, profile=self.profile, name='Secret album',
                                             slug='secret-album')
        private_tag = GalleryTag.objects.create(owner=self.owner, profile=self.profile, name='Secret tag',
                                                slug='secret-tag')
        private_entry = GalleryEntry.objects.get(slug='photo-0')
        private_entry.album = private_album
        private_entry.tags.add(private_tag)
        private_entry.save()
        count, data = self.query_count('/api/v1/public/gallery')
        self.assertLessEqual(count, 10, f'gallery list used {count} queries')
        self.assertEqual(len(data['entries']), 20)
        first = next(item for item in data['entries'] if item['slug'] == 'photo-0')
        self.assertIsNone(first['album'])
        self.assertEqual([tag['slug'] for tag in first['tags']], ['tag'])
        public = next(item for item in data['entries'] if item['slug'] == 'photo-1')
        self.assertEqual(public['album']['slug'], 'album')
        self.assertEqual(public['category']['slug'], 'category')
        self.assertEqual([tag['slug'] for tag in public['tags']], ['tag'])

    def test_article_read_paths_use_bounded_queries(self):
        limits = (
            ('/api/v1/public/articles', 12),
            ('/api/v1/public/articles/article-1', 12),
            ('/api/v1/public/writing', 28),
        )
        for path, limit in limits:
            with self.subTest(path=path):
                count, _data = self.query_count(path)
                self.assertLessEqual(count, limit, f'{path} used {count} queries')

    def test_public_article_taxonomy_visibility_survives_prefetch(self):
        private_tag = Tag.objects.create(owner=self.owner, profile=self.profile, name='Secret topic',
                                         slug='secret-topic')
        article = Article.objects.get(slug='article-1')
        article.tags.add(private_tag)
        _count, writing = self.query_count('/api/v1/public/writing')
        first = next(item for item in writing['articles'] if item['slug'] == 'article-1')
        self.assertEqual([tag['slug'] for tag in first['tags']], ['topic'])
        _count, detail = self.query_count('/api/v1/public/articles/article-1')
        self.assertNotIn('secret-topic', str(detail))


@override_settings(ALLOWED_HOSTS=['testserver'])
class PublicProfileQueryBudgetTests(TestCase):
    def test_profile_list_prefetches_settings_and_social_links(self):
        owner = get_user_model().objects.create_superuser(username='profile-perf-owner', password='fixture')
        now = timezone.now()
        pub = {'status': 'published', 'approved': True, 'publish_at': now - timedelta(days=1)}
        for index in range(20):
            profile = SiteProfile.objects.create(owner=owner, slug=f'profile-{index}',
                                                 display_name=f'Profile {index}', **pub)
            publish_site_settings(owner=owner, profile=profile, show_resume=True, **pub)
            SocialLink.objects.create(owner=owner, profile=profile, slug=f'link-{index}', label='Fixture',
                                      url='https://example.com', position=1, **pub)
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/v1/public/profiles')
        self.assertEqual(response.status_code, 200)
        self.assertLessEqual(len(queries), 8, f'profile list used {len(queries)} queries')
        data = response.json()
        self.assertEqual(data['count'], 20)
        self.assertEqual(data['results'][0]['settings']['show_resume'], True)
        self.assertEqual(len(data['results'][0]['social_links']), 1)
