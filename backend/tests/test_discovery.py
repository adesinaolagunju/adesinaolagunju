from datetime import timedelta
from tests.helpers import publish_site_settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from core.models import Article, Category, GalleryEntry, MediaAsset, Project, SiteProfile, SiteSettings


@override_settings(PUBLIC_SITE_URL='https://fixture.example')
class DiscoveryTests(TestCase):
    def test_visibility_and_stable_records(self):
        owner = get_user_model().objects.create_user(username='discovery-fixture')
        now = timezone.now()
        pub = {'owner': owner, 'status': 'published', 'publish_at': now - timedelta(days=1)}
        profile = SiteProfile.objects.create(slug='fixture', display_name='Fixture', bio='Published bio', **pub)
        settings = publish_site_settings(profile=profile, **pub)
        category = Category.objects.create(profile=profile, slug='general', name='General', **pub)
        article = Article.objects.create(profile=profile, category=category, author=owner, slug='public',
                                         title='Public article', excerpt='A & B', **pub)
        Article.objects.create(profile=profile, category=category, author=owner, slug='draft',
                               title='Private draft', owner=owner)
        Article.objects.create(profile=profile, category=category, author=owner, slug='future',
                               title='Future article', owner=owner, status='published',
                               publish_at=now + timedelta(days=1))
        Article.objects.create(profile=profile, category=category, author=owner, slug='noindex',
                               title='Noindex article', noindex=True, **pub)
        Project.objects.create(profile=profile, slug='secret', title='Confidential project',
                               category='Work', role='Dev', is_confidential=True, **pub)
        Project.objects.create(profile=profile, slug='public', title='Public project',
                               category='Work', role='Dev', **pub)
        asset = MediaAsset.objects.create(owner=owner, public_id='fixture', width=1, height=1, format='jpg',
                                          size=1, alt='Fixture', checksum='fixture', visibility='public',
                                          upload_status='ready')
        GalleryEntry.objects.create(profile=profile, slug='hidden', title='Draft gallery', alt='fixture',
                                    asset=asset, **{**pub, 'status': 'draft'})
        GalleryEntry.objects.create(profile=profile, slug='public', title='Public gallery', alt='fixture',
                                    asset=asset, **pub)
        response = self.client.get('/api/v1/public/discovery/fixture')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        # Topics with a public article are records too (the album below has no public photo, so it is absent).
        self.assertEqual({x['title'] for x in data['records']}, {'Public article', 'Public project', 'Public gallery', 'General'})
        record = next(x for x in data['records'] if x['kind'] == 'article')
        self.assertEqual(record['id'], f'article:{article.pk}')
        self.assertEqual(record['url'], 'https://fixture.example/insights/public')
        self.assertTrue(record['published'])
        self.assertTrue(record['updated'])
        profile.status = 'draft'  # the profile is the live switch; site settings no longer gate
        profile.save()
        self.assertEqual(self.client.get('/api/v1/public/discovery/fixture').status_code, 404)

    @override_settings(PUBLIC_SITE_URL='')
    def test_missing_origin_fails_closed(self):
        owner = get_user_model().objects.create_user(username='no-origin')
        pub = {'owner': owner, 'status': 'published', 'publish_at': timezone.now()}
        profile = SiteProfile.objects.create(slug='fixture', display_name='Fixture', **pub)
        publish_site_settings(profile=profile, **pub)
        self.assertEqual(self.client.get('/api/v1/public/discovery/fixture').status_code, 503)
