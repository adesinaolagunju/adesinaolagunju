"""Phase 26 aggregate analytics, privacy settings and administrative audit tests."""
import io
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from core.analytics import apply_retention, record_event
from core.authentication import issue_token
from core.models import (AdminAuditEvent, AdminSession, AnalyticsDaily, Article, Category,
                         PrivacySettings, Project, SiteProfile)


@override_settings(ALLOWED_HOSTS=['testserver'], ANALYTICS_INGEST_SECRET='fixture-ingest-secret')
class AnalyticsTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(username='analytics-owner', password='fixture-password')
        session = AdminSession.objects.create(user=self.user, expires_at=timezone.now() + timedelta(days=1))
        self.admin_headers = {
            'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
            'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access'),
        }
        self.ingest_headers = {'HTTP_X_INTERNAL_AUTH': 'fixture-ingest-secret'}
        self.visitor = Client()

    def public_profile(self, slug):
        past = timezone.now() - timedelta(minutes=1)
        return SiteProfile.objects.create(owner=self.user, slug=slug, display_name=slug,
                                          status='published', approved=True, publish_at=past)

    def test_ingest_aggregates_real_events_without_storing_pii(self):
        for _ in range(2):
            response = self.visitor.post('/api/v1/public/analytics/event',
                                         {'event': 'page_view', 'path': '/articles/example'},
                                         content_type='application/json',
                                         HTTP_USER_AGENT='Mozilla/5.0', REMOTE_ADDR='203.0.113.77',
                                         **self.ingest_headers)
            self.assertEqual(response.status_code, 204)
        row = AnalyticsDaily.objects.get()
        self.assertEqual((row.path, row.event_type, row.views), ('/articles/example', 'page_view', 2))
        field_names = {field.name for field in AnalyticsDaily._meta.get_fields()}
        self.assertFalse(field_names & {'ip', 'ip_address', 'user_agent', 'cookie', 'visitor_id', 'payload'})
        self.assertNotIn('203.0.113.77', str(row.__dict__))

    def test_bot_and_invalid_requests_are_not_recorded(self):
        filtered = (
            ({'event': 'page_view', 'path': '/about'}, 'Googlebot/2.1'),
            ({'event': 'page_view', 'path': '/admin/private'}, 'Mozilla/5.0'),
            ({'event': 'page_view', 'path': '/articles/../../private'}, 'Mozilla/5.0'),
        )
        statuses = []
        for payload, agent in filtered:
            response = self.visitor.post('/api/v1/public/analytics/event', payload, content_type='application/json',
                                         HTTP_USER_AGENT=agent, **self.ingest_headers)
            statuses.append(response.status_code)
        self.assertEqual(statuses, [204, 204, 204], statuses)
        malformed = (
            {'event': 'arbitrary', 'path': '/about'},
            {'event': 'page_view', 'path': '/about', 'extra': 'value'},
        )
        for payload in malformed:
            response = self.visitor.post('/api/v1/public/analytics/event', payload, content_type='application/json',
                                         **self.ingest_headers)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.visitor.post('/api/v1/public/analytics/event',
                                           {'event': 'page_view', 'path': '/about'},
                                           content_type='application/json').status_code, 403)
        self.assertFalse(AnalyticsDaily.objects.exists())

    def test_disabled_collection_stops_aggregation(self):
        privacy = PrivacySettings.current()
        privacy.analytics_enabled = False
        privacy.save()
        result = record_event(path='/about', event_type='page_view', user_agent='Mozilla/5.0')
        self.assertEqual(result, {'recorded': False, 'reason': 'disabled'})
        self.assertFalse(AnalyticsDaily.objects.exists())

    def test_overview_reports_zero_data_distinctly_and_ranks_real_public_content(self):
        path = '/api/v1/admin/analytics'
        self.assertNotEqual(self.visitor.get(path).status_code, 200)
        empty = self.visitor.get(path, {'days': 7}, **self.admin_headers).json()
        self.assertTrue(empty['available'])
        self.assertFalse(empty['has_data'])
        self.assertEqual((empty['total_views'], empty['total_events'], len(empty['series'])), (0, 0, 7))
        self.assertEqual(self.visitor.get(path, {'days': 12}, **self.admin_headers).status_code, 400)

        profile = self.public_profile('viewer-profile')
        past = timezone.now() - timedelta(minutes=1)
        category = Category.objects.create(profile=profile, owner=self.user, slug='fixture', name='Fixture',
                                           status='published', approved=True, publish_at=past)
        Article.objects.create(profile=profile, category=category, owner=self.user, author=self.user,
                               slug='public-metric', title='Public metric title',
                               status='published', approved=True, publish_at=past)
        Article.objects.create(profile=profile, category=category, owner=self.user, author=self.user,
                               slug='private-metric', title='Private metric title')
        Project.objects.create(profile=profile, owner=self.user, slug='public-project', title='Public project title',
                               category='Fixture', role='Fixture', status='published', approved=True, publish_at=past)
        for slug in ('public-metric', 'private-metric', 'public-project'):
            prefix = 'portfolio' if 'project' in slug else 'articles'
            record_event(path=f'/{prefix}/{slug}', event_type='page_view', user_agent='Mozilla/5.0')
        data = self.visitor.get(path, {'days': 30}, **self.admin_headers).json()
        self.assertTrue(data['has_data'])
        self.assertEqual(data['top_articles'], [{'slug': 'public-metric', 'title': 'Public metric title', 'views': 1}])
        self.assertEqual(data['top_projects'], [{'slug': 'public-project', 'title': 'Public project title', 'views': 1}])
        self.assertNotIn('Private metric title', str(data))
        self.assertIn('no-store', self.visitor.get(path, **self.admin_headers)['Cache-Control'])

    def test_admin_mutations_create_sanitized_audit_rows_and_require_authorization(self):
        self.assertNotEqual(self.visitor.get('/api/v1/admin/audit').status_code, 200)
        response = self.visitor.post('/api/v1/admin/profiles',
                                     {'slug': 'audited', 'display_name': 'Audited', 'password': 'must-not-be-stored'},
                                     content_type='application/json', **self.admin_headers)
        self.assertEqual(response.status_code, 201)
        event = AdminAuditEvent.objects.get()
        self.assertEqual(event.actor, self.user)
        self.assertIn('post', event.action)
        self.assertEqual(event.object_type, 'request')
        self.assertIsNotNone(event.timestamp)
        self.assertEqual(set(event.metadata), {'status_code', 'outcome'})
        self.assertNotIn('must-not-be-stored', str(event.metadata))
        self.assertNotIn('must-not-be-stored', str(event.action))
        listing = self.visitor.get('/api/v1/admin/audit', **self.admin_headers)
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.json()['count'], 1)
        self.assertIn('no-store', listing['Cache-Control'])
        self.assertEqual(self.visitor.get('/api/v1/admin/audit', {'days': 4000}, **self.admin_headers).status_code, 400)

    def test_privacy_policy_reflects_actual_processing_without_private_data(self):
        record_event(path='/articles/public-metric', event_type='page_view', user_agent='Mozilla/5.0')
        public = self.visitor.get('/api/v1/public/privacy').json()
        self.assertTrue(public['analytics_enabled'])
        self.assertTrue(public['analytics_configured'])
        self.assertTrue(public['collection_active'])
        self.assertFalse(public['external_analytics_enabled'])
        self.assertEqual(public['external_provider'], '')
        self.assertEqual(public['analytics_retention_days'], 90)
        self.assertIn('ip_address', public['not_collected'])
        self.assertNotIn('public-metric', str(public))
        self.assertIn('no-store', self.visitor.get('/api/v1/public/privacy')['Cache-Control'])
        self.assertNotEqual(self.visitor.get('/api/v1/admin/privacy').status_code, 200)
        updated = self.visitor.post('/api/v1/admin/privacy', {
            'analytics_enabled': False, 'analytics_retention_days': 14, 'audit_retention_days': 90,
        }, content_type='application/json', **self.admin_headers)
        self.assertEqual(updated.status_code, 200)
        self.assertFalse(self.visitor.get('/api/v1/public/privacy').json()['analytics_enabled'])
        self.assertEqual(self.visitor.get('/api/v1/public/privacy').json()['analytics_retention_days'], 14)
        self.assertEqual(AdminAuditEvent.objects.filter(action='privacy.updated').count(), 1)

    @override_settings(ANALYTICS_INGEST_SECRET='')
    def test_missing_ingest_secret_is_reported_as_inactive(self):
        public = self.visitor.get('/api/v1/public/privacy').json()
        self.assertTrue(public['analytics_enabled'])
        self.assertFalse(public['analytics_configured'])
        self.assertFalse(public['collection_active'])
        overview = self.visitor.get('/api/v1/admin/analytics', **self.admin_headers).json()
        self.assertTrue(overview['available'])
        self.assertFalse(overview['collection_enabled'])
        response = self.visitor.post('/api/v1/public/analytics/event',
                                     {'event': 'page_view', 'path': '/about'},
                                     content_type='application/json', **self.ingest_headers)
        self.assertEqual(response.status_code, 503)
        self.assertFalse(AnalyticsDaily.objects.exists())

    def test_retention_is_explicit_bounded_and_dry_runnable(self):
        privacy = PrivacySettings.current()
        privacy.analytics_retention_days = 1
        privacy.audit_retention_days = 30
        privacy.save()
        row = AnalyticsDaily.objects.create(day=timezone.localdate(), path='/about', event_type='page_view', views=1)
        AnalyticsDaily.objects.filter(pk=row.pk).update(day=timezone.localdate() - timedelta(days=10))
        audit = AdminAuditEvent.objects.create(actor=self.user, action='fixture', object_type='fixture')
        AdminAuditEvent.objects.filter(pk=audit.pk).update(timestamp=timezone.now() - timedelta(days=40))
        dry = apply_retention(dry_run=True)
        self.assertEqual((dry['analytics_rows'], dry['audit_rows']), (1, 1))
        self.assertEqual((AnalyticsDaily.objects.count(), AdminAuditEvent.objects.count()), (1, 1))
        output = io.StringIO()
        call_command('apply_analytics_retention', apply=True, batch_size=1, stdout=output)
        self.assertIn('analytics_deleted=1', output.getvalue())
        self.assertFalse(AnalyticsDaily.objects.exists())
        self.assertFalse(AdminAuditEvent.objects.exists())
        with self.assertRaises(SystemExit):
            call_command('apply_analytics_retention', stdout=io.StringIO())
