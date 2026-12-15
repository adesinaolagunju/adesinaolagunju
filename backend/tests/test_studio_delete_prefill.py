"""The Studio's profile record is complete, and deleting an album keeps its photos."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Album, Category, ContentAudit, GalleryEntry, MediaAsset, SiteProfile


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='x' * 50)
class StudioProfileAndDeleteTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='studio-owner', password='fixture')
        past = timezone.now() - timedelta(days=1)
        self.public = {'owner': self.owner, 'status': 'published', 'publish_at': past}
        self.profile = SiteProfile.objects.create(slug='studio', display_name='Fixture', headline='Head', bio='Bio',
                                                  highlights='Fact', **self.public)
        self.client = APIClient(HTTP_X_INTERNAL_AUTH='x' * 50)
        self.client.force_authenticate(self.owner)

    def test_admin_profile_returns_every_editable_field_and_the_portrait_key(self):
        data = self.client.get(f'/api/v1/admin/profiles/{self.profile.pk}').json()
        self.assertEqual((data['headline'], data['bio'], data['highlights']), ('Head', 'Bio', 'Fact'))
        self.assertIsNone(data['portrait'])

    def test_permanent_delete_removes_the_row(self):
        album = Album.objects.create(profile=self.profile, slug='trip', name='Trip', **self.public)
        response = self.client.delete(f'/api/v1/admin/gallery/albums/{album.pk}',
                                      {'expected_revision': album.revision, 'permanent': True, 'confirm': True}, format='json')
        self.assertEqual(response.status_code, 204, response.content)
        self.assertFalse(Album.objects.filter(pk=album.pk).exists())
        self.assertTrue(ContentAudit.objects.filter(event='deleted', entity_type='album').exists())

    def test_permanent_delete_of_a_topic(self):
        topic = Category.objects.create(profile=self.profile, slug='essays', name='Essays', **self.public)
        response = self.client.delete(f'/api/v1/admin/writing/categories/{topic.pk}',
                                      {'expected_revision': topic.revision, 'permanent': True, 'confirm': True}, format='json')
        self.assertEqual(response.status_code, 204, response.content)
        self.assertFalse(Category.objects.filter(pk=topic.pk).exists())

    def test_deleting_an_album_keeps_its_photos(self):
        album = Album.objects.create(profile=self.profile, slug='kept', name='Kept', **self.public)
        asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'a' * 32, resource_type='image',
                                          format='png', width=10, height=10, size=10, alt='Alt', checksum='c' * 64)
        entry = GalleryEntry.objects.create(profile=self.profile, album=album, asset=asset, slug='photo', title='Photo',
                                            alt='Alt', **self.public)
        response = self.client.delete(f'/api/v1/admin/gallery/albums/{album.pk}',
                                      {'expected_revision': album.revision, 'permanent': True, 'confirm': True}, format='json')
        self.assertEqual(response.status_code, 204, response.content)
        entry.refresh_from_db()
        self.assertIsNone(entry.album_id)
