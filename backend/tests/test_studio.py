from datetime import timedelta

from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile, update_profile
from core.models import AdminSession, SiteSettings, SocialLink


@override_settings(ALLOWED_HOSTS=['testserver'])
class StudioTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(username='studio-owner', password='test-password')
        session = AdminSession.objects.create(user=self.user, expires_at=timezone.now() + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def test_overview_requires_authorization_and_reports_real_counts_and_audit(self):
        path = '/api/v1/admin/overview'
        self.assertNotEqual(self.client.get(path).status_code, 200)
        profile = create_profile(actor=self.user, slug='draft', display_name='Draft')
        update_profile(profile_id=profile.pk, expected_revision=1, actor=self.user, changes={'headline': 'Updated'})
        published = create_profile(actor=self.user, slug='published', display_name='Published', status='published')
        publish_site_settings(owner=self.user, profile=published, status='archived')
        SocialLink.objects.create(owner=self.user, profile=published, slug='link', label='Link', url='https://example.com')
        response = self.client.get(path, **self.headers)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['counts']['profiles'], {'draft': 1, 'published': 1, 'archived': 0})
        self.assertEqual(data['counts']['settings']['archived'], 1)
        self.assertEqual(data['counts']['social_links']['draft'], 1)
        self.assertEqual(data['media_count'], 0)
        self.assertEqual(len(data['recent_profiles']), 2)
        self.assertEqual(len(data['activity']), 3)
        self.assertIn('no-store', response['Cache-Control'])

    def test_profile_list_filter_pagination_create_and_single_profile_limit(self):
        path = '/api/v1/admin/profiles'
        response = self.client.post(path, {'slug': 'new', 'display_name': 'New'}, content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()['status'], 'draft')
        second = self.client.post(path, {'slug': 'another', 'display_name': 'Other'}, content_type='application/json', **self.headers)
        self.assertEqual(second.status_code, 409)
        self.assertIn('single profile', str(second.json()).lower())
        listed = self.client.get(path, **self.headers).json()
        self.assertEqual((listed['count'], len(listed['results'])), (1, 1))
        self.assertEqual(self.client.get(path, {'search': 'New'}, **self.headers).json()['count'], 1)
        self.assertEqual(self.client.get(path, {'status': 'draft'}, **self.headers).json()['count'], 1)
        self.assertEqual(self.client.get(path, {'status': 'invalid'}, **self.headers).status_code, 400)
