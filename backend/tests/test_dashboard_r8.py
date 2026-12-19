"""Phase R8: the Studio dashboard summary (profile strength, content counts, this week)."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.content_services import create_profile
from core.dashboard_views import strength_checks
from core.models import (AdminSession, AnalyticsDaily, ContactMessage, IdentitySection, MediaAsset, MediaUsage, Project, Skill, SkillGroup,
                         SocialLink)
from tests.helpers import publish_site_settings

PRIVATE = 'Private-dashboard-marker'


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class DashboardTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='dash-owner', password='pw')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='dash', display_name='Dash Owner', **self.pub)
        publish_site_settings(profile=self.profile, **self.pub)
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.client = APIClient()

    def get(self):
        response = self.client.get('/api/v1/admin/dashboard', **self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        return response.json()

    def test_requires_an_admin_session(self):
        self.assertIn(self.client.get('/api/v1/admin/dashboard', HTTP_X_INTERNAL_AUTH=settings.INTERNAL_AUTH_SECRET).status_code, (401, 403))

    def test_empty_profile_scores_zero_and_lists_every_check_with_a_fix_link(self):
        data = self.get()
        self.assertEqual(data['profile']['display_name'], 'Dash Owner')
        self.assertTrue(data['profile']['live'])
        self.assertEqual(data['strength']['score'], 0)
        checks = data['strength']['checks']
        self.assertEqual(sum(item['weight'] for item in checks), 100)
        self.assertTrue(all(item['fix_url'].startswith('/admin/') and not item['done'] for item in checks))
        self.assertEqual([item['key'] for item in data['content']][:3], ['projects', 'articles', 'experiences'])

    def test_content_counts_split_published_and_drafts(self):
        Project.objects.create(owner=self.owner, profile=self.profile, title='Live', slug='live', role='Dev', **self.pub)
        Project.objects.create(owner=self.owner, profile=self.profile, title='Draft', slug='draft', role='Dev', status='draft')
        projects = next(item for item in self.get()['content'] if item['key'] == 'projects')
        self.assertEqual((projects['total'], projects['published'], projects['href']), (2, 1, '/admin/work'))

    def test_strength_follows_the_content(self):
        self.profile.headline = 'Engineer'
        self.profile.bio = 'A' * 120
        self.profile.save()
        asset = MediaAsset.objects.create(owner=self.owner, public_id='p', alt='Portrait', width=10, height=10, size=100, visibility='public', upload_status='ready')
        MediaUsage.objects.create(asset=asset, content_type='core.siteprofile', object_id=self.profile.pk, role='portrait')
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='chapter', slug='c', title='C', **self.pub)
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='G', slug='g', **self.pub)
        for index in range(5):
            Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name=f'S{index}', slug=f's{index}', **self.pub)
        for index in range(2):
            SocialLink.objects.create(owner=self.owner, profile=self.profile, slug=f'l{index}', url=f'https://example.com/{index}', **self.pub)
        publish_site_settings(profile=self.profile, contact_email='owner@example.com')
        strength = self.get()['strength']
        done = {item['key'] for item in strength['checks'] if item['done']}
        self.assertEqual(done, {'headline', 'bio', 'portrait', 'story', 'skills', 'social', 'contact'})
        self.assertEqual(strength['score'], 10 + 10 + 15 + 10 + 5 + 5 + 5)

    def test_drafts_do_not_count_towards_strength(self):
        for index in range(3):
            Project.objects.create(owner=self.owner, profile=self.profile, title=f'P{index}', slug=f'p{index}', role='Dev', status='draft')
        published = {key: 0 for key in ('projects', 'articles', 'experiences', 'skills', 'testimonials')}
        checks = {item['key']: item['done'] for item in strength_checks(self.profile, published)['checks']}
        self.assertFalse(checks['projects'])

    def test_week_numbers_and_no_private_text(self):
        today = timezone.localdate()
        AnalyticsDaily.objects.create(day=today, path='/about', event_type='page_view', views=7)
        AnalyticsDaily.objects.create(day=today - timedelta(days=9), path='/about', event_type='page_view', views=3)
        AnalyticsDaily.objects.create(day=today, path='/about', event_type='search', views=50)
        ContactMessage.objects.create(name=PRIVATE, email='p@example.test', subject=PRIVATE, message=PRIVATE, consent=True)
        response = self.client.get('/api/v1/admin/dashboard', **self.headers)
        week = response.json()['week']
        self.assertEqual(week, {'views': 7, 'views_previous': 3, 'messages': 1, 'unread': 1})
        self.assertNotIn(PRIVATE, response.content.decode())

    def test_query_count_is_bounded(self):
        with CaptureQueriesContext(connection) as queries:
            self.get()
        # Session checks, the profile, the live check, one aggregate per content type, the strength checks and the week.
        self.assertLessEqual(len(queries), 30)
