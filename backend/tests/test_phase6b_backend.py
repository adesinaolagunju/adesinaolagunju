"""Phase 6b backend: case-study work type and search fields, album covers, attention for both gaps."""
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.models import AdminSession, Album, MediaAsset, Project, SiteProfile
from tests.helpers import publish_site_settings


def _admin(owner):
    session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
    return {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
            'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}


def _asset(owner, label, visibility='public', upload_status='ready'):
    # Cloudinary-shaped id: the public URL is only built for ids in this form.
    public_id = 'personal-brand/media/' + uuid.uuid5(uuid.NAMESPACE_URL, label).hex
    return MediaAsset.objects.create(owner=owner, public_id=public_id, width=10, height=10, format='jpg', size=1, alt='Cover',
                                     checksum=label, visibility=visibility, upload_status=upload_status)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PhaseSixBBackendTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='six-b-owner', password='fixture')
        self.now = timezone.now()
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='six-b', display_name='Fixture', status='published',
                                                  publish_at=self.now - timedelta(days=1))
        publish_site_settings(profile=self.profile, status='published', publish_at=self.now - timedelta(days=1))
        self.pub = {'status': 'published', 'publish_at': self.now - timedelta(days=1)}
        self.headers = _admin(self.owner)
        self.client = APIClient()

    def test_case_study_work_type_and_search_fields_are_public(self):
        Project.objects.create(owner=self.owner, profile=self.profile, slug='team-work', title='Team work', category='Work',
                               role='Dev', work_type='team', meta_title='Team work | Fixture', meta_description='A team project.', **self.pub)
        data = self.client.get('/api/v1/public/portfolio/team-work').json()
        self.assertEqual(data['work_type'], 'team')
        self.assertEqual(data['meta_title'], 'Team work | Fixture')
        self.assertEqual(data['meta_description'], 'A team project.')

    def test_work_type_defaults_to_independent_and_rejects_unknown_values(self):
        project = Project.objects.create(owner=self.owner, profile=self.profile, slug='plain', title='Plain', category='Work',
                                         role='Dev', **self.pub)
        self.assertEqual(project.work_type, 'independent')
        project.work_type = 'freelance'
        with self.assertRaises(Exception):
            project.full_clean()

    def test_album_cover_must_be_a_public_ready_image(self):
        album_payload = {'profile': self.profile.pk, 'name': 'Harbour', 'slug': 'harbour', 'description': '', 'position': 0, 'status': 'published', 'publish_at': None}
        private = _asset(self.owner, 'private-cover', visibility='private')
        response = self.client.post('/api/v1/admin/gallery/albums', {**album_payload, 'cover': private.pk}, format='json', **self.headers)
        self.assertEqual(response.status_code, 400)
        self.assertIn('cover', response.json()['error']['fields'])
        ok = _asset(self.owner, 'public-cover')
        response = self.client.post('/api/v1/admin/gallery/albums', {**album_payload, 'cover': ok.pk}, format='json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(Album.objects.get(slug='harbour').cover_id, ok.pk)

    def test_public_album_shows_its_cover_only_while_public(self):
        cover = _asset(self.owner, 'album-cover')
        album = Album.objects.create(owner=self.owner, profile=self.profile, name='Harbour', slug='harbour', status='published', cover=cover)
        from core.models import GalleryEntry
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, album=album, asset=cover, title='Photo', slug='photo',
                                    alt='Harbour', **self.pub)
        data = self.client.get('/api/v1/public/gallery/albums').json()
        self.assertIsNotNone(next(item for item in data if item['slug'] == 'harbour')['cover'])
        cover.visibility = 'private'
        cover.save()
        data = self.client.get('/api/v1/public/gallery/albums').json()
        self.assertIsNone(next((item for item in data if item['slug'] == 'harbour'), {'cover': None})['cover'])

    def test_attention_lists_case_studies_without_search_text_and_albums_without_cover(self):
        Project.objects.create(owner=self.owner, profile=self.profile, slug='bare', title='Bare', category='Work', role='Dev', **self.pub)
        Album.objects.create(owner=self.owner, profile=self.profile, name='Bare album', slug='bare-album', status='published')
        response = self.client.get('/api/v1/admin/attention', **self.headers).json()
        reasons = {item['reason_code'] for item in response['items']}
        self.assertIn('missing_project_meta', reasons)
        self.assertIn('missing_album_cover', reasons)
        self.assertEqual(response['counts']['missing_album_cover'], 1)
        album_item = next(item for item in response['items'] if item['reason_code'] == 'missing_album_cover')
        self.assertEqual(album_item['fix_url'], '/admin/gallery')
        project = Project.objects.get(slug='bare')
        project.meta_description = 'Now described.'
        project.save()
        reasons_after = {item['reason_code'] for item in self.client.get('/api/v1/admin/attention', **self.headers).json()['items']}
        self.assertNotIn('missing_project_meta', reasons_after)
