from datetime import timedelta
from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, MediaAsset, SiteSettings


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class ProfessionalTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='professional-owner', password='fixture')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='profile', display_name='Fixture', status='published',
                                      approved=True, publish_at=self.now - timedelta(days=1))
        publish_site_settings(owner=self.owner, profile=self.profile, status='published', approved=True,
                                    publish_at=self.now - timedelta(days=1))
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'b' * 32,
            width=10, height=10, format='png', size=100, alt='Fixture', visibility='public',
            checksum='b' * 64, upload_status='ready')

    def post(self, kind, values):
        return self.client.post(f'/api/v1/admin/professional/{kind}', values,
                                content_type='application/json', **self.headers)

    def test_empty_sections_and_private_resources(self):
        self.assertEqual(self.client.get('/api/v1/public/professional/teaching').json()['results'], [])
        base = {'profile': self.profile.pk, 'title': 'Fixture resource', 'slug': 'fixture', 'attachment': self.asset.pk,
                'video_id': 'dQw4w9WgXcQ', 'metric_label': 'Private metric', 'metric_value': '99'}
        created = self.post('teaching', base)
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(self.client.get('/api/v1/public/professional/teaching').json()['results'], [])
        public = self.post('teaching', {**base, 'slug': 'public', 'status': 'published', 'approved': True,
                                       'publish_at': self.now.isoformat()})
        self.assertEqual(public.status_code, 201, public.content)
        result = self.client.get('/api/v1/public/professional/teaching').json()['results']
        self.assertEqual(len(result), 1)
        self.assertIsNone(result[0]['attachment_url'])
        self.assertEqual(result[0]['video_id'], '')
        self.assertIsNone(result[0]['metric'])
        self.assertNotIn('fixture', [x['slug'] for x in result])
        rights = self.post('teaching', {**base, 'slug': 'with-rights', 'status': 'published', 'approved': True,
            'publish_at': self.now.isoformat(), 'video_rights_approved': True,
            'attachment_rights_approved': True, 'metric_verified': True})
        self.assertEqual(rights.status_code, 201, rights.content)
        approved = next(x for x in self.client.get('/api/v1/public/professional/teaching').json()['results']
                        if x['slug'] == 'with-rights')
        self.assertEqual(approved['video_id'], 'dQw4w9WgXcQ')
        self.assertIn('res.cloudinary.com', approved['attachment_url'])
        self.assertEqual(approved['metric']['value'], '99')

    def test_dates_links_and_programme_fields(self):
        base = {'profile': self.profile.pk, 'title': 'Fixture', 'slug': 'fixture'}
        invalid = self.post('speaking', {**base, 'start_date': '2026-03-05', 'end_date': '2026-03-01'})
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(self.post('media', {**base, 'public_url': 'javascript:alert(1)'}).status_code, 400)
        self.assertEqual(self.post('media', {**base, 'public_url': 'https://user:secret@example.com'}).status_code, 400)
        created = self.post('programmes', {**base, 'launch_date': '2025-01-01', 'start_date': '2026-02-01',
            'duration_weeks': 18, 'areas': [f'Area {i}' for i in range(9)], 'certificates': ['One', 'Two'],
            'status': 'published', 'approved': True, 'publish_at': self.now.isoformat()})
        self.assertEqual(created.status_code, 201, created.content)
        data = self.client.get('/api/v1/public/professional/programmes').json()['results'][0]
        self.assertEqual(data['launch_date'], '2025-01-01')
        self.assertEqual(data['start_date'], '2026-02-01')
        self.assertEqual((data['duration_weeks'], len(data['areas']), len(data['certificates'])), (18, 9, 2))
