"""Phase 5a: topics seeding, album endpoints, gallery taxonomy removal, writing API removal."""
from datetime import timedelta
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from core.content_services import create_profile
from core.models import Album, Category, GalleryEntry, MediaAsset
from tests.helpers import publish_site_settings

SEEDED_SLUGS = ['pan-africanism', 'african-history', 'technology-ai', 'education',
                'economics-governance', 'entrepreneurship-leadership']


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class SeedTopicsTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='topics-owner', password='fixture')
        self.now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': self.now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='topics', display_name='Fixture', headline='',
                                      bio='Fixture biography', **self.pub)

    def test_creates_six_drafts_and_is_idempotent(self):
        out = StringIO()
        call_command('seed_topics', stdout=out)
        self.assertIn('created as drafts: 6', out.getvalue())
        topics = Category.objects.filter(profile=self.profile)
        self.assertEqual(sorted(topics.values_list('slug', flat=True)), sorted(SEEDED_SLUGS))
        self.assertEqual({topic.status for topic in topics}, {'draft'})
        self.assertFalse(Category.public.filter(profile=self.profile).exists())
        call_command('seed_topics', stdout=StringIO())
        self.assertEqual(topics.count(), 6)

    def test_rerun_never_overwrites_an_owner_edit(self):
        call_command('seed_topics', stdout=StringIO())
        topic = Category.objects.get(profile=self.profile, slug='education')
        topic.name = 'Owner-edited name'
        topic.status = 'published'
        topic.publish_at = self.now - timedelta(days=1)
        topic.save()
        call_command('seed_topics', stdout=StringIO())
        topic.refresh_from_db()
        self.assertEqual(topic.name, 'Owner-edited name')
        self.assertEqual(topic.status, 'published')

    def test_refuses_to_guess_between_several_profiles(self):
        create_profile(actor=self.owner, slug='second', display_name='Second', headline='', bio='x', **self.pub)
        from django.core.management.base import CommandError
        with self.assertRaises(CommandError):
            call_command('seed_topics', stdout=StringIO())
        call_command('seed_topics', '--profile-slug', 'second', stdout=StringIO())
        self.assertEqual(Category.objects.filter(slug='education').get().profile.slug, 'second')


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class AlbumEndpointTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='album-owner', password='fixture')
        self.now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': self.now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='albums', display_name='Fixture', headline='',
                                      bio='Fixture biography', **self.pub)
        publish_site_settings(owner=self.owner, profile=self.profile, **self.pub)
        self.asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'b' * 32,
            width=10, height=10, format='png', size=100, alt='Fixture', visibility='public',
            checksum='b' * 64, upload_status='ready', resource_type='image')
        self.album = Album.objects.create(owner=self.owner, profile=self.profile, name='Lagos 2024', slug='lagos-2024',
                                          description='Streets and markets.', **self.pub)
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=self.asset, album=self.album,
                                    title='Public photo', slug='public-photo', alt='Fixture', **self.pub)
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=self.asset, album=self.album,
                                    title='Draft photo', slug='draft-photo', alt='Fixture',
                                    status='draft')
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=self.asset, album=self.album,
                                    title='Archived photo', slug='archived-photo', alt='Fixture',
                                    **{**self.pub, 'status': 'archived'})
        self.empty = Album.objects.create(owner=self.owner, profile=self.profile, name='Empty', slug='empty', **self.pub)
        self.draft_album = Album.objects.create(owner=self.owner, profile=self.profile, name='Draft album',
                                                slug='draft-album')
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=self.asset, album=self.draft_album,
                                    title='Photo in draft album', slug='photo-in-draft-album', alt='Fixture', **self.pub)

    def test_album_list_shows_only_public_albums_with_a_published_photo(self):
        data = self.client.get('/api/v1/public/gallery/albums').json()
        self.assertEqual([item['slug'] for item in data], ['lagos-2024'])
        self.assertEqual(data[0]['description'], 'Streets and markets.')

    def test_album_detail_lists_only_published_public_photos(self):
        data = self.client.get('/api/v1/public/gallery/albums/lagos-2024').json()
        self.assertEqual(data['album']['name'], 'Lagos 2024')
        self.assertEqual([entry['slug'] for entry in data['entries']], ['public-photo'])
        text = str(data)
        self.assertNotIn('draft-photo', text)
        self.assertNotIn('archived-photo', text)

    def test_hidden_albums_are_not_found(self):
        self.assertEqual(self.client.get('/api/v1/public/gallery/albums/empty').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/gallery/albums/draft-album').status_code, 404)

    def test_gallery_taxonomy_endpoints_for_categories_and_tags_are_gone(self):
        headers = {}
        for kind in ('categories', 'tags'):
            with self.subTest(kind=kind):
                response = self.client.get(f'/api/v1/admin/gallery/{kind}', **headers)
                self.assertIn(response.status_code, (401, 403, 404))
        self.assertFalse(hasattr(GalleryEntry, 'category'))
        self.assertFalse(hasattr(GalleryEntry, 'tags'))

    def test_writing_public_api_is_removed(self):
        self.assertEqual(self.client.get('/api/v1/public/writing').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/writing/taxonomy').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/writing/any-slug').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/articles/category/any-slug').status_code, 404)
