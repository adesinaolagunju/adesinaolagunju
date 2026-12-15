import io
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image

from core.authentication import issue_token
from core.models import AdminSession, MediaAsset, MediaUsage


def image_bytes():
    output = io.BytesIO()
    image = Image.new('RGB', (8, 6), 'red')
    exif = Image.Exif()
    exif[0x0131] = 'private metadata'
    image.save(output, format='JPEG', exif=exif)
    return output.getvalue()


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud',
                   CLOUDINARY_API_KEY='test-api-key', CLOUDINARY_API_SECRET='test-api-secret')
class MediaTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='test-password')
        session = AdminSession.objects.create(user=self.owner, expires_at=timezone.now() + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.path = '/api/v1/admin/media'

    def upload(self, data=None, visibility='private'):
        return self.client.post(self.path, {
            'file': SimpleUploadedFile('../../unsafe.jpg', data if data is not None else image_bytes(), content_type='image/jpeg'),
            'alt': 'Accessible description', 'visibility': visibility,
        }, **self.headers)

    @staticmethod
    def provider_success(file, **options):
        with Image.open(file) as image:
            assert not image.getexif()
            assert image.size == (8, 6)
        return {'public_id': options['public_id'], 'resource_type': 'image', 'type': options['type']}

    @patch('core.media_services.cloudinary.uploader.upload')
    def test_signed_upload_metadata_private_and_duplicate(self, provider):
        provider.side_effect = self.provider_success
        response = self.upload()
        self.assertEqual(response.status_code, 201)
        asset = response.json()
        self.assertIsNone(asset['url'])
        self.assertEqual(asset['visibility'], 'private')
        self.assertEqual((asset['width'], asset['height']), (8, 6))
        self.assertNotIn('unsafe', asset['public_id'])
        self.assertEqual(provider.call_args.kwargs['type'], 'authenticated')
        self.assertNotIn('unsigned', provider.call_args.kwargs)
        duplicate = self.upload()
        self.assertEqual(duplicate.status_code, 409)
        # The editor reuses the image that is already there instead of failing.
        self.assertEqual(duplicate.json()['existing']['id'], asset['id'])
        self.assertEqual(provider.call_count, 1)

    @patch('core.media_services.cloudinary.uploader.upload')
    def test_public_upload_has_only_safe_url_and_stripped_exif(self, provider):
        provider.side_effect = self.provider_success
        response = self.upload(visibility='public')
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()['url'].startswith('https://res.cloudinary.com/test-cloud/image/upload/'))
        self.assertEqual(provider.call_args.kwargs['type'], 'upload')

    @patch('core.media_services.cloudinary.uploader.upload')
    def test_invalid_svg_spoofed_bytes_and_dimension_limit(self, provider):
        self.assertEqual(self.upload(b'<svg xmlns="http://www.w3.org/2000/svg"></svg>').status_code, 400)
        self.assertEqual(self.upload(b'x' * (8 * 1024 * 1024 + 1)).status_code, 400)
        with patch('core.media_services.MAX_PIXELS', 1):
            self.assertEqual(self.upload().status_code, 400)
        provider.assert_not_called()

    @patch('core.media_services.cloudinary.uploader.upload')
    def test_provider_failure_is_redacted_and_retry_uses_same_reservation(self, provider):
        provider.side_effect = RuntimeError('sensitive provider detail')
        result = self.upload()
        self.assertEqual(result.status_code, 503)
        self.assertNotIn('sensitive provider detail', result.content.decode())
        self.assertEqual(MediaAsset.objects.get().upload_status, 'failed')
        provider.side_effect = self.provider_success
        result = self.upload()
        self.assertEqual(result.status_code, 201)
        self.assertEqual(MediaAsset.objects.count(), 1)
        self.assertEqual(MediaAsset.objects.get().upload_status, 'ready')

    @patch('core.media_services.cloudinary.uploader.destroy')
    @patch('core.media_services.cloudinary.uploader.upload')
    def test_referenced_assets_cannot_be_deleted(self, upload, destroy):
        upload.side_effect = self.provider_success
        asset = MediaAsset.objects.get(pk=self.upload().json()['id'])
        MediaUsage.objects.create(asset=asset, content_type='core.siteprofile', object_id=1, role='hero')
        self.assertEqual(self.client.delete(f'{self.path}/{asset.pk}', **self.headers).status_code, 409)
        destroy.assert_not_called()
        self.assertTrue(MediaAsset.objects.filter(pk=asset.pk).exists())

    @patch('core.media_services.cloudinary.uploader.destroy')
    @patch('core.media_services.cloudinary.uploader.upload')
    def test_provider_delete_failure_keeps_record(self, upload, destroy):
        upload.side_effect = self.provider_success
        asset = MediaAsset.objects.get(pk=self.upload().json()['id'])
        destroy.side_effect = RuntimeError('sensitive provider detail')
        response = self.client.delete(f'{self.path}/{asset.pk}', **self.headers)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('sensitive provider detail', response.content.decode())
        self.assertTrue(MediaAsset.objects.filter(pk=asset.pk).exists())

    def test_media_requires_internal_superuser(self):
        self.assertNotEqual(self.client.get(self.path).status_code, 200)
        self.owner.is_superuser = False
        self.owner.save(update_fields=['is_superuser'])
        self.assertNotEqual(self.client.get(self.path, **self.headers).status_code, 200)

    @patch('core.media_services.cloudinary.uploader.upload')
    def test_patch_updates_details_with_revision_and_blocks_visibility_change(self, upload):
        upload.side_effect = self.provider_success
        asset = MediaAsset.objects.get(pk=self.upload().json()['id'])
        res = self.client.patch(f'{self.path}/{asset.pk}', {
            'expected_revision': asset.revision, 'alt': 'Updated alt', 'caption': 'Cap', 'credit': 'Cred', 'focal_x': 0.2, 'focal_y': 0.8,
        }, content_type='application/json', **self.headers)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual((data['alt'], data['caption'], data['credit'], data['revision']), ('Updated alt', 'Cap', 'Cred', asset.revision + 1))
        stale = self.client.patch(f'{self.path}/{asset.pk}', {
            'expected_revision': asset.revision, 'alt': 'Stale', 'caption': '', 'credit': '', 'focal_x': 0.5, 'focal_y': 0.5,
        }, content_type='application/json', **self.headers)
        self.assertEqual(stale.status_code, 409)
        blocked = self.client.patch(f'{self.path}/{asset.pk}', {
            'expected_revision': asset.revision + 1, 'alt': 'X', 'caption': '', 'credit': '', 'focal_x': 0.5, 'focal_y': 0.5, 'visibility': 'public',
        }, content_type='application/json', **self.headers)
        self.assertEqual(blocked.status_code, 400)

    @patch('core.media_services.cloudinary.uploader.destroy')
    @patch('core.media_services.cloudinary.uploader.upload')
    def test_successful_delete_and_orphan_cleanup_dry_run(self, upload, destroy):
        upload.side_effect = self.provider_success
        destroy.return_value = {'result': 'ok'}
        asset = MediaAsset.objects.get(pk=self.upload().json()['id'])
        MediaAsset.objects.filter(pk=asset.pk).update(created_at=timezone.now() - timedelta(days=40))
        output = io.StringIO()
        call_command('cleanup_media_orphans', '--include-ready', stdout=output)
        self.assertIn('Dry run', output.getvalue())
        destroy.assert_not_called()
        with self.assertRaises(CommandError):
            call_command('cleanup_media_orphans', '--execute', stdout=io.StringIO())
        self.assertEqual(self.client.delete(f'{self.path}/{asset.pk}', **self.headers).status_code, 204)
        self.assertEqual(destroy.call_args.kwargs['type'], 'authenticated')
        self.assertFalse(MediaAsset.objects.filter(pk=asset.pk).exists())
