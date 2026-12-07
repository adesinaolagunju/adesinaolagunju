"""Phase 7c backend: album photo count (visible photos only) and related case-study covers on services."""
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Album, GalleryEntry, MediaAsset, MediaUsage, Project, ProfileSlug, Service, SiteProfile
from tests.helpers import publish_site_settings


def _asset(owner, label, visibility='public'):
    public_id = 'personal-brand/media/' + uuid.uuid5(uuid.NAMESPACE_URL, label).hex
    return MediaAsset.objects.create(owner=owner, public_id=public_id, width=10, height=10, format='jpg', size=1, alt=f'Alt {label}',
                                     checksum=label, visibility=visibility, upload_status='ready')


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PhaseSevenCBackendTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='seven-c-owner', password='fixture')
        self.now = timezone.now()
        self.past = self.now - timedelta(days=1)
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='seven-c', display_name='Fixture', headline='H',
                                                  status='published', publish_at=self.past)
        ProfileSlug.objects.create(profile=self.profile, slug='seven-c')
        publish_site_settings(profile=self.profile, status='published', publish_at=self.past)
        self.album = Album.objects.create(owner=self.owner, profile=self.profile, name='Harbour', slug='harbour', status='published')
        self.client = APIClient()

    def _entry(self, slug, asset, status='published'):
        return GalleryEntry.objects.create(owner=self.owner, profile=self.profile, album=self.album, asset=asset, title=slug, slug=slug,
                                           alt='Alt', status=status, publish_at=self.past)

    def test_album_photo_count_counts_only_visible_photos(self):
        self._entry('one', _asset(self.owner, 'one'))
        self._entry('two', _asset(self.owner, 'two'))
        self._entry('draft', _asset(self.owner, 'draft'), status='draft')
        self._entry('private', _asset(self.owner, 'private', visibility='private'))
        data = self.client.get('/api/v1/public/gallery/albums').json()
        harbour = next(item for item in data if item['slug'] == 'harbour')
        self.assertEqual(harbour['photo_count'], 2)

    def test_service_related_projects_carry_their_cover(self):
        project = Project.objects.create(owner=self.owner, profile=self.profile, slug='bridge', title='Bridge', category='Work',
                                         role='Dev', status='published', publish_at=self.past)
        cover = _asset(self.owner, 'bridge-cover')
        MediaUsage.objects.create(asset=cover, content_type='core.project', object_id=project.pk, role='cover')
        service = Service.objects.create(owner=self.owner, profile=self.profile, name='Consulting', slug='consulting',
                                         status='published', publish_at=self.past, available=True, enquiry_type='web_project')
        service.related_projects.add(project)
        results = self.client.get('/api/v1/public/services').json()['results']
        related = results[0]['related_projects']
        self.assertEqual(related[0]['slug'], 'bridge')
        self.assertIsNotNone(related[0]['cover'])
        self.assertEqual(related[0]['cover']['alt'], 'Alt bridge-cover')
