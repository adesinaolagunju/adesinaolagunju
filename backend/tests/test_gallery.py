import io
from datetime import timedelta

from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image

from core.authentication import issue_token
from core.content_services import create_profile
from core.media_services import MediaInUse, delete_media, normalize_image
from core.models import AdminSession, GalleryEntry, MediaAsset, MediaUsage, SiteSettings


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class GalleryTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='gallery-owner', password='fixture')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='gallery-profile', display_name='Fixture',
                                      status='published', approved=True, publish_at=self.now - timedelta(days=1))
        publish_site_settings(owner=self.owner, profile=self.profile, status='published', approved=True,
                                    publish_at=self.now - timedelta(days=1))
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'a' * 32,
                                                width=10, height=10, format='png', size=100, alt='Fixture',
                                                visibility='public', checksum='a' * 64, upload_status='ready')

    def post(self, path, body):
        return self.client.post(path, body, content_type='application/json', **self.headers)

    def test_exif_removed(self):
        image = Image.new('RGB', (2, 2))
        exif = Image.Exif()
        exif[270] = 'private metadata'
        source = io.BytesIO()
        image.save(source, format='JPEG', exif=exif)
        result, *_ = normalize_image(SimpleUploadedFile('fixture.jpg', source.getvalue()))
        self.assertFalse(Image.open(io.BytesIO(result)).getexif())

    def test_gallery_visibility_album_reorder_and_usage(self):
        album = self.post('/api/v1/admin/gallery/albums', {'profile': self.profile.pk, 'name': 'Album',
                          'slug': 'album', 'status': 'published', 'approved': True,
                          'publish_at': (self.now - timedelta(hours=1)).isoformat()})
        self.assertEqual(album.status_code, 201, album.content)
        payload = {'profile': self.profile.pk, 'asset': self.asset.pk, 'album': album.json()['id'],
                   'title': 'Fixture', 'slug': 'fixture', 'alt': 'Fixture alt', 'consent': True}
        created = self.post('/api/v1/admin/gallery/entries', payload)
        self.assertEqual(created.status_code, 201, created.content)
        entry = created.json()
        self.assertEqual(self.client.get('/api/v1/public/gallery/fixture').status_code, 404)
        self.assertTrue(MediaUsage.objects.filter(asset=self.asset, content_type='core.galleryentry').exists())
        with self.assertRaises(MediaInUse):
            delete_media(actor=self.owner, asset_id=self.asset.pk)
        denied = self.post('/api/v1/admin/gallery/batch/publish',
                           {'items': [{'id': entry['id'], 'expected_revision': entry['revision']}]})
        self.assertEqual(denied.status_code, 400)
        published = self.post('/api/v1/admin/gallery/batch/publish',
                              {'confirm': True, 'items': [{'id': entry['id'], 'expected_revision': entry['revision']}]})
        self.assertEqual(published.status_code, 200, published.content)
        listing = self.client.get('/api/v1/public/gallery', {'album': 'album'}).json()
        self.assertEqual([x['slug'] for x in listing['entries']], ['fixture'])
        self.assertEqual(listing['entries'][0]['date_precision'], '')
        self.assertEqual(self.client.get('/api/v1/public/gallery', {'album': 'missing'}).json()['entries'], [])
        stale = self.post('/api/v1/admin/gallery/batch/reorder',
                          {'items': [{'id': entry['id'], 'expected_revision': entry['revision']}]})
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(GalleryEntry.objects.get(pk=entry['id']).position, 0)

    def test_private_and_unconsented_media_cannot_publish(self):
        self.asset.visibility = 'private'
        self.asset.save()
        response = self.post('/api/v1/admin/gallery/entries', {
            'profile': self.profile.pk, 'asset': self.asset.pk, 'title': 'Private', 'slug': 'private',
            'alt': 'Private', 'consent': True, 'status': 'published', 'approved': True,
            'publish_at': self.now.isoformat()})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get('/api/v1/public/gallery').json()['entries'], [])
