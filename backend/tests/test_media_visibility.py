"""Phase 3: changing an asset between public and private delivery. Cloudinary is always mocked."""
import io
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import DatabaseError
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, Article, Category, GalleryEntry, MediaAsset
from tests.helpers import publish_site_settings

PUBLIC_ID = 'personal-brand/media/' + 'e' * 32


def tiny_jpeg():
    output = io.BytesIO()
    Image.new('RGB', (8, 6), 'red').save(output, format='JPEG')
    return output.getvalue()


def rename_result(to_type):
    def result(public_id, to_public_id, **options):
        return {'public_id': public_id, 'type': options['to_type'], 'resource_type': 'image'}
    return result


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud',
                   CLOUDINARY_API_KEY='test-api-key', CLOUDINARY_API_SECRET='test-api-secret')
class MediaVisibilityEndpointTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='media-owner', password='fixture')
        session = AdminSession.objects.create(user=self.owner, expires_at=timezone.now() + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.asset = MediaAsset.objects.create(owner=self.owner, public_id=PUBLIC_ID, width=8, height=6, format='jpg',
                                               size=10, alt='Fixture', checksum='f' * 64, visibility='public',
                                               upload_status='ready', resource_type='image')
        self.path = f'/api/v1/admin/media/{self.asset.pk}/visibility'

    def post(self, body, headers=None):
        return self.client.post(self.path, body, content_type='application/json', **(self.headers if headers is None else headers))

    def test_requires_superuser_authentication(self):
        response = self.post({'expected_revision': 1, 'visibility': 'private'}, headers={})
        self.assertIn(response.status_code, (401, 403))
        self.asset.refresh_from_db()
        self.assertEqual(self.asset.visibility, 'public')

    @patch('core.media_services.cloudinary.uploader.rename')
    def test_revision_conflict_is_409_and_calls_no_provider(self, rename):
        response = self.post({'expected_revision': 99, 'visibility': 'private'})
        self.assertEqual(response.status_code, 409)
        rename.assert_not_called()

    @patch('core.media_services.cloudinary.uploader.rename')
    def test_public_to_private_moves_delivery_and_bumps_revision(self, rename):
        rename.side_effect = rename_result('authenticated')
        response = self.post({'expected_revision': self.asset.revision, 'visibility': 'private'})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['visibility'], 'private')
        self.asset.refresh_from_db()
        self.assertEqual(self.asset.visibility, 'private')
        self.assertEqual(self.asset.revision, 2)
        kwargs = rename.call_args.kwargs
        self.assertEqual((kwargs['type'], kwargs['to_type']), ('upload', 'authenticated'))
        self.assertEqual(rename.call_args.args[:2], (PUBLIC_ID, PUBLIC_ID))

    @patch('core.media_services.cloudinary.uploader.rename')
    def test_private_to_public_moves_delivery_back(self, rename):
        self.asset.visibility = 'private'
        self.asset.save()
        rename.side_effect = rename_result('upload')
        response = self.post({'expected_revision': self.asset.revision, 'visibility': 'public'})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(rename.call_args.kwargs['type'], 'authenticated')
        self.assertEqual(rename.call_args.kwargs['to_type'], 'upload')

    @patch('core.media_services.cloudinary.uploader.rename')
    def test_provider_failure_is_503_and_database_is_unchanged(self, rename):
        rename.side_effect = RuntimeError('sensitive provider detail')
        response = self.post({'expected_revision': self.asset.revision, 'visibility': 'private'})
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('sensitive provider detail', response.content.decode())
        self.asset.refresh_from_db()
        self.assertEqual((self.asset.visibility, self.asset.revision), ('public', 1))

    @patch('core.media_services.MediaAsset.save', side_effect=DatabaseError('database down'))
    @patch('core.media_services.cloudinary.uploader.rename')
    def test_database_failure_after_provider_success_reverses_the_move(self, rename, _save):
        rename.side_effect = rename_result('authenticated')
        with self.assertRaises(DatabaseError):
            self.post({'expected_revision': self.asset.revision, 'visibility': 'private'})
        self.assertEqual(rename.call_count, 2)
        self.assertEqual(rename.call_args.kwargs['to_type'], 'upload')  # best-effort reversal
        self.asset.refresh_from_db()
        self.assertEqual(self.asset.visibility, 'public')

    @patch('core.media_services.cloudinary.uploader.rename')
    def test_private_asset_stops_gallery_and_article_cover_showing(self, rename):
        profile = create_profile(actor=self.owner, slug='media-profile', display_name='Media', status='published',
                                 publish_at=timezone.now() - timedelta(days=1))
        publish_site_settings(profile=profile, owner=self.owner)
        GalleryEntry.objects.create(owner=self.owner, profile=profile, asset=self.asset, slug='photo', title='Photo',
                                    alt='Alt', status='published')
        category = Category.objects.create(owner=self.owner, profile=profile, slug='general', name='General')
        Article.objects.create(owner=self.owner, author=self.owner, profile=profile, category=category, slug='cover-article', title='Cover article',
                               cover=self.asset, status='published', publish_at=timezone.now() - timedelta(days=1))
        self.assertIn('photo', [item['slug'] for item in self.client.get('/api/v1/public/gallery').json()['entries']])
        rename.side_effect = rename_result('authenticated')
        self.post({'expected_revision': self.asset.revision, 'visibility': 'private'})
        self.assertNotIn('photo', [item['slug'] for item in self.client.get('/api/v1/public/gallery').json()['entries']])
        article = self.client.get('/api/v1/public/articles/cover-article')
        self.assertEqual(article.status_code, 200)
        self.assertIsNone(article.json()['cover'])

    def test_upload_defaults_to_public(self):
        with patch('core.media_services.cloudinary.uploader.upload') as upload:
            upload.side_effect = lambda _payload, **kw: {'public_id': kw['public_id'], 'resource_type': 'image', 'type': kw['type']}
            response = self.client.post('/api/v1/admin/media', {
                'file': SimpleUploadedFile('photo.jpg', tiny_jpeg(), content_type='image/jpeg'),
                'alt': 'Default visibility',
            }, **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()['visibility'], 'public')
        self.assertEqual(upload.call_args.kwargs['type'], 'upload')
