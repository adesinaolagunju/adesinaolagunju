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
from core.models import (Album, Article, Category, GalleryEntry, MediaAsset,
                         SiteProfile, SiteSettings, SocialLink, Tag)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PublicReadQueryBudgetTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='perf-owner', password='fixture')
        self.now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': self.now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='perf', display_name='Fixture', headline='',
                                      bio='Fixture biography', **self.pub)
        publish_site_settings(owner=self.owner, profile=self.profile, **self.pub)
        self.asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'a' * 32,
            width=10, height=10, format='png', size=100, alt='Fixture', visibility='public',
            checksum='a' * 64, upload_status='ready', resource_type='image')
        self.album = Album.objects.create(owner=self.owner, profile=self.profile, name='Album', slug='album', **self.pub)
        for index in range(20):
            GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=self.asset,
                album=self.album, title=f'Photo {index}', slug=f'photo-{index}', alt='Fixture alt', **self.pub)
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

    def test_gallery_list_and_album_use_bounded_queries_and_keep_visibility(self):
        private_album = Album.objects.create(owner=self.owner, profile=self.profile, name='Secret album',
                                             slug='secret-album')
        private_entry = GalleryEntry.objects.get(slug='photo-0')
        private_entry.album = private_album
        private_entry.save()
        count, data = self.query_count('/api/v1/public/gallery')
        self.assertLessEqual(count, 10, f'gallery list used {count} queries')
        self.assertEqual(len(data['entries']), 20)
        first = next(item for item in data['entries'] if item['slug'] == 'photo-0')
        self.assertIsNone(first['album'])
        public = next(item for item in data['entries'] if item['slug'] == 'photo-1')
        self.assertEqual(public['album']['slug'], 'album')
        self.assertNotIn('category', public)
        self.assertNotIn('tags', public)
        count, album = self.query_count('/api/v1/public/gallery/albums/album')
        self.assertLessEqual(count, 10, f'album used {count} queries')
        self.assertEqual(album['album']['slug'], 'album')
        self.assertEqual(len(album['entries']), 19)  # photo-0 moved to a private album
        self.assertEqual(self.client.get('/api/v1/public/gallery/albums/secret-album').status_code, 404)

    def test_article_read_paths_use_bounded_queries(self):
        limits = (
            ('/api/v1/public/articles', 12),
            ('/api/v1/public/articles/article-1', 12),
            ('/api/v1/public/articles/index', 28),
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
        _count, writing = self.query_count('/api/v1/public/articles/index')
        first = next(item for item in writing['results'] if item['slug'] == 'article-1')
        self.assertEqual([tag['slug'] for tag in first['tags']], ['topic'])
        _count, detail = self.query_count('/api/v1/public/articles/article-1')
        self.assertNotIn('secret-topic', str(detail))


@override_settings(ALLOWED_HOSTS=['testserver'])
class PublicProfileQueryBudgetTests(TestCase):
    def test_profile_list_prefetches_settings_and_social_links(self):
        owner = get_user_model().objects.create_superuser(username='profile-perf-owner', password='fixture')
        now = timezone.now()
        pub = {'status': 'published', 'publish_at': now - timedelta(days=1)}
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


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PublicCareerQueryBudgetTests(TestCase):
    """R0: the career endpoint loaded organisations, skills and media per item (140 queries on real data)."""

    def setUp(self):
        from core.models import CareerOrganization, Credential, Education, Experience, MediaUsage, Skill, SkillGroup
        self.models = (CareerOrganization, Credential, Education, Experience, MediaUsage, Skill, SkillGroup)
        self.owner = get_user_model().objects.create_superuser(username='career-perf', password='fixture')
        self.pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='career-perf', display_name='Fixture', headline='',
                                      bio='Fixture biography', **self.pub)
        publish_site_settings(owner=self.owner, profile=self.profile, **self.pub)
        _org, _cred, _edu, _exp, _usage, Skill, SkillGroup = self.models
        self.group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Group', slug='group',
                                               **self.pub)
        self.hidden_group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Hidden group',
                                                      slug='hidden-group')
        self.skills = [Skill.objects.create(owner=self.owner, profile=self.profile, group=self.group,
                                            name=name, slug=name.lower(), **self.pub) for name in ('beta', 'Alpha')]
        self.private_skill = Skill.objects.create(owner=self.owner, profile=self.profile, group=self.group,
                                                  name='Private', slug='private')
        Skill.objects.create(owner=self.owner, profile=self.profile, group=self.hidden_group, name='In hidden',
                             slug='in-hidden', **self.pub)
        self.counter = 0

    def asset(self, visibility='public'):
        self.counter += 1
        return MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + f'{self.counter:032x}',
            width=10, height=10, format='png', size=100, alt='Fixture', visibility=visibility,
            checksum=f'{self.counter:064x}', upload_status='ready', resource_type='image')

    def add_items(self, count):
        CareerOrganization, Credential, Education, Experience, MediaUsage, _skill, _group = self.models
        for index in range(count):
            n = self.counter + index
            public_org = CareerOrganization.objects.create(owner=self.owner, profile=self.profile, name=f'Org {n}',
                                                           slug=f'org-{n}', **self.pub)
            private_org = CareerOrganization.objects.create(owner=self.owner, profile=self.profile,
                                                            name=f'Private org {n}', slug=f'private-org-{n}')
            job = Experience.objects.create(owner=self.owner, profile=self.profile, organization=public_org,
                role=f'Role {n}', slug=f'role-{n}', start_precision='year', start_year=2020, **self.pub)
            job.skills.set([*self.skills, self.private_skill])
            Education.objects.create(owner=self.owner, profile=self.profile, organization=private_org,
                organization_name=f'Fallback {n}', degree='BSc', slug=f'edu-{n}', **self.pub)
            credential = Credential.objects.create(owner=self.owner, profile=self.profile, organization=public_org,
                title=f'Cert {n}', slug=f'cert-{n}', issued_precision='year', issued_year=2024, **self.pub)
            credential.skills.set(self.skills)
            MediaUsage.objects.create(asset=self.asset(), content_type='core.credential', object_id=credential.pk,
                                      role='certificate')
            MediaUsage.objects.create(asset=self.asset('private'), content_type='core.experience', object_id=job.pk,
                                      role='evidence')

    def fetch(self):
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/v1/public/career/career-perf')
        self.assertEqual(response.status_code, 200, response.content)
        return len(queries), response.json()

    def test_query_count_is_bounded_and_does_not_grow_with_items(self):
        self.add_items(2)
        small, _ = self.fetch()
        self.add_items(10)
        large, data = self.fetch()
        self.assertLessEqual(large, 15, f'career used {large} queries')
        self.assertEqual(small, large, 'query count must not depend on the number of items')
        self.assertEqual(len(data['experiences']), 12)

    def test_visibility_rules_are_unchanged(self):
        self.add_items(1)
        _count, data = self.fetch()
        job = data['experiences'][0]
        self.assertEqual(job['organization'], 'Org 0')
        self.assertEqual([skill['name'] for skill in job['skills']], ['Alpha', 'beta'])  # sorted, private skill hidden
        self.assertIsNone(job['media'])  # private asset is never exposed
        self.assertEqual(data['education'][0]['organization'], 'Fallback 0')  # unpublished organisation falls back
        credential = data['credentials'][0]
        self.assertTrue(credential['media']['url'].startswith('https://res.cloudinary.com/fixture/'))
        self.assertEqual([group['slug'] for group in data['skill_groups']], ['group'])
        self.assertEqual([skill['slug'] for skill in data['skill_groups'][0]['skills']], ['alpha', 'beta'])
        self.assertIn('skills', data['navigation'])
