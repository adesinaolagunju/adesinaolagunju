"""Phase 29 provider isolation regressions: no live Cloudinary or Resend calls."""
import io
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image

from core.media_services import upload_media


def tiny_png():
    output = io.BytesIO()
    Image.new('RGB', (2, 2), '#123456').save(output, format='PNG')
    return SimpleUploadedFile('fixture.png', output.getvalue(), content_type='image/png')


@override_settings(
    ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud',
    CLOUDINARY_API_KEY='synthetic-key-name', CLOUDINARY_API_SECRET='synthetic-secret-name',
)
class CloudinaryMockTests(TestCase):
    def test_upload_uses_mocked_provider_and_marks_asset_ready(self):
        owner = get_user_model().objects.create_superuser(username='media-owner', password='fixture')
        calls = []

        def fake_upload(_payload, **kwargs):
            calls.append(kwargs)
            return {'public_id': kwargs['public_id'], 'resource_type': 'image', 'type': kwargs['type']}

        with patch('core.media_services.cloudinary.uploader.upload', side_effect=fake_upload):
            asset = upload_media(actor=owner, upload=tiny_png(), alt='Fixture image', visibility='public')

        self.assertEqual(asset.upload_status, 'ready')
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0]['cloud_name'], 'test-cloud')
        self.assertEqual(calls[0]['type'], 'upload')
        self.assertEqual(calls[0]['public_id'], asset.public_id)
