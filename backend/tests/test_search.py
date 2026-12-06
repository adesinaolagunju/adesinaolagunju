from datetime import timedelta

from tests.helpers import publish_site_settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.utils import timezone

from core.search_views import vector
from django.contrib.postgres.search import SearchQuery
from core.models import (Article, Category, Credential, GalleryEntry, IdentitySection, Initiative,
                         MediaAsset, Project, SiteProfile, SiteSettings)


class PublicSearchTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_user(username='search-fixture')
        self.public = {'owner': self.owner, 'status': 'published', 'approved': True,
                       'publish_at': timezone.now() - timedelta(days=1)}
        self.profile = SiteProfile.objects.create(slug='search-fixture', display_name='Fixture',
                                                  bio='Curious biography', **self.public)
        publish_site_settings(profile=self.profile, **self.public)
        self.category = Category.objects.create(profile=self.profile, slug='general', name='General', **self.public)

    def search(self, q, page=1):
        return self.client.get('/api/v1/public/search', {'q': q, 'page': page})

    def test_all_types_and_private_exclusions(self):
        IdentitySection.objects.create(profile=self.profile, kind='chapter', slug='bio', title='Quantum biography',
                                       body='visible', is_private=False, **self.public)
        IdentitySection.objects.create(profile=self.profile, kind='chapter', slug='hidden', title='Quantum secret',
                                       is_private=True, **self.public)
        Article.objects.create(profile=self.profile, category=self.category, author=self.owner, slug='article',
                               title='Quantum article', excerpt='<script>alert(1)</script>', **self.public)
        Article.objects.create(profile=self.profile, category=self.category, author=self.owner, slug='draft',
                               title='Quantum draft', owner=self.owner)
        Project.objects.create(profile=self.profile, slug='project', title='Quantum project', category='tech',
                               role='author', **self.public)
        Project.objects.create(profile=self.profile, slug='private', title='Quantum private', category='tech',
                               role='author', is_confidential=True, **self.public)
        asset = MediaAsset.objects.create(owner=self.owner, public_id='fixture', width=1, height=1, format='jpg',
                                          size=1, alt='fixture', checksum='abc', visibility='public',
                                          upload_status='ready')
        GalleryEntry.objects.create(profile=self.profile, asset=asset, slug='image', title='Quantum gallery',
                                    alt='image', consent=True, **self.public)
        GalleryEntry.objects.create(profile=self.profile, asset=asset, slug='no-consent', title='Quantum hidden',
                                    alt='image', consent=False, **self.public)
        Credential.objects.create(profile=self.profile, slug='credential', title='Quantum credential',
                                  issued_precision='year', issued_year=2020, **self.public)
        Initiative.objects.create(profile=self.profile, slug='initiative', title='Quantum initiative', **self.public)
        response = self.search('quantum')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['count'], 6)
        self.assertEqual({item['group'] for item in data['results']},
                         {'biography', 'articles', 'projects', 'gallery', 'credentials', 'initiatives'})
        self.assertEqual(next(item['url'] for item in data['results'] if item['group'] == 'biography'),
                         '/my-story#chapter-bio')
        self.assertNotIn('Quantum secret', str(data))
        self.assertNotIn('Quantum draft', str(data))
        self.assertNotIn('Quantum private', str(data))
        self.assertNotIn('Quantum hidden', str(data))
        self.assertEqual(response['X-Robots-Tag'], 'noindex, nofollow')
        self.assertIn('no-store', response['Cache-Control'])

    def test_bounds_special_characters_and_pagination(self):
        for n in range(12):
            Initiative.objects.create(profile=self.profile, slug=f'item-{n}', title=f'Orchid {n}', **self.public)
        first = self.search('orchid').json()
        second = self.search('orchid', 2).json()
        self.assertEqual(first['count'], 12)
        self.assertEqual(len(first['results']), 10)
        self.assertEqual(len(second['results']), 2)
        self.assertFalse(set(item['title'] for item in first['results']) &
                         set(item['title'] for item in second['results']))
        self.assertEqual(self.search('x' * 151).status_code, 400)
        self.assertEqual(self.search('a', 101).status_code, 400)
        self.assertEqual(self.search('a', '9' * 5000).status_code, 400)
        self.assertEqual(self.search('"<> & :*').status_code, 200)

    def test_title_relevance_postgresql(self):
        if connection.vendor != 'postgresql':
            self.skipTest('PostgreSQL full-text ranking required')
        Initiative.objects.create(profile=self.profile, slug='body', title='Other', description='orchid', **self.public)
        Initiative.objects.create(profile=self.profile, slug='title', title='Orchid', **self.public)
        self.assertEqual(self.search('orchid').json()['results'][0]['title'], 'Orchid')

    def test_postgresql_search_index_is_usable(self):
        if connection.vendor != 'postgresql':
            self.skipTest('PostgreSQL GIN index required')
        with connection.cursor() as cursor:
            cursor.execute('SET LOCAL enable_seqscan = off')
        document = vector(('title',), ('description',))
        plan = Initiative.objects.annotate(document=document).filter(
            document=SearchQuery('orchid', config='english', search_type='plain')).explain()
        self.assertIn('srch_initiative_gin', plan)
