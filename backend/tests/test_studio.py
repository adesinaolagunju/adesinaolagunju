from datetime import timedelta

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
        SiteSettings.objects.create(owner=self.user, profile=published, status='archived')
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

    def test_profile_list_filter_pagination_create_and_conflict(self):
        path = '/api/v1/admin/profiles'
        for index in range(22):
            create_profile(actor=self.user, slug=f'profile-{index}', display_name=f'Person {index}')
        first = self.client.get(path, **self.headers).json()
        self.assertEqual((first['count'], len(first['results'])), (22, 20))
        self.assertEqual(len(self.client.get(path, {'page': 2}, **self.headers).json()['results']), 2)
        self.assertEqual(self.client.get(path, {'search': 'Person 1'}, **self.headers).json()['count'], 11)
        self.assertEqual(self.client.get(path, {'status': 'published'}, **self.headers).json()['count'], 0)
        self.assertEqual(self.client.get(path, {'status': 'invalid'}, **self.headers).status_code, 400)
        response = self.client.post(path, {'slug': 'new', 'display_name': 'New'}, content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()['status'], 'draft')
        self.assertEqual(self.client.post(path, {'slug': 'new', 'display_name': 'Other'}, content_type='application/json', **self.headers).status_code, 409)
