"""Phase R6: editable site text and the Now / Uses / Press kit pages."""
import re
from datetime import timedelta
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core import site_text as rules
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, ContentAudit, SitePage, SiteSettings, SiteText

DOC = {'type': 'doc', 'content': [
    {'type': 'heading', 'attrs': {'level': 2}, 'content': [{'type': 'text', 'text': 'December focus'}]},
    {'type': 'paragraph', 'content': [{'type': 'text', 'text': 'Teaching the second AiCE cohort.'}]},
]}


class SiteTextRulesTests(SimpleTestCase):
    def test_validation_and_cleaning(self):
        self.assertEqual(rules.errors({'work.title': 'My work', 'home.hero.primary_href': '/insights', 'footer.explore': ''}), {})
        self.assertIn('values', rules.errors({'nope.key': 'x'}))
        self.assertIn('values', rules.errors('x'))
        self.assertIn('work.title', rules.errors({'work.title': 'x' * 81}))
        self.assertIn('work.title', rules.errors({'work.title': 3}))
        self.assertIn('home.hero.primary_href', rules.errors({'home.hero.primary_href': 'javascript:alert(1)'}))
        # Empty values and values equal to the default are not stored.
        self.assertEqual(rules.clean({'work.title': '  ', 'work.eyebrow': 'Engineering portfolio', 'gallery.title': ' Photos '}),
                         {'gallery.title': 'Photos'})
        self.assertEqual(rules.public_overrides({'gallery.title': 'Photos', 'gone.key': 'x', 'home.hero.primary_href': 'javascript:1'}),
                         {'gallery.title': 'Photos'})

    def test_frontend_defaults_match_the_registry(self):
        path = Path(__file__).resolve().parents[2] / 'frontend' / 'lib' / 'site-copy.ts'
        if not path.exists():
            self.skipTest('frontend not checked out')
        source = path.read_text()
        block = source[source.index('export const COPY_DEFAULTS'):source.index('\n};', source.index('export const COPY_DEFAULTS'))]
        pairs = dict(re.findall(r'^\s{2}"([a-z_.]+)": "((?:[^"\\]|\\.)*)",?$', block, re.MULTILINE))
        self.assertEqual(pairs, {key: value[2] for key, value in rules.KEYS.items()})


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret')
class SiteTextAndPagesApiTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='text-owner', password='fixture')
        now = timezone.now()
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='text', display_name='Text', bio='Bio.', status='published',
                                      publish_at=now - timedelta(minutes=1))
        settings = SiteSettings.objects.get(profile=self.profile)
        settings.status, settings.publish_at = 'published', now - timedelta(minutes=1)
        settings.save()
        self.client = APIClient()

    def post(self, path, body):
        return self.client.post(path, {'profile': self.profile.pk, **body}, format='json', **self.headers)

    def site(self):
        return self.client.get('/api/v1/public/site-settings/text').json()

    def test_site_text_round_trip(self):
        studio = self.client.get(f'/api/v1/admin/site-text?profile={self.profile.pk}', **self.headers).json()
        self.assertEqual((studio['revision'], studio['values']), (0, {}))
        self.assertEqual({item['key'] for item in studio['keys']}, set(rules.KEYS))
        self.assertEqual(self.site()['copy'], {})
        saved = self.post('/api/v1/admin/site-text', {'expected_revision': 0,
                                                       'values': {'work.title': 'Things I built', 'contact.title': ''}})
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(self.site()['copy'], {'work.title': 'Things I built'})
        self.assertEqual(self.post('/api/v1/admin/site-text', {'expected_revision': 0, 'values': {}}).status_code, 409)
        bad = self.post('/api/v1/admin/site-text', {'expected_revision': 1, 'values': {'home.hero.primary_href': '//evil.example'}})
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(SiteText.objects.get(profile=self.profile).values, {'work.title': 'Things I built'})
        self.assertTrue(ContentAudit.objects.filter(entity_type='sitetext').exists())

    def page_body(self, **changes):
        return {'kind': 'now', 'expected_revision': 0, 'enabled': False, 'title': 'Now', 'intro': 'This month.',
                'body': DOC, 'meta_description': '', **changes}

    def test_pages_are_hidden_until_switched_on(self):
        studio = self.client.get(f'/api/v1/admin/site-pages?profile={self.profile.pk}', **self.headers).json()
        self.assertEqual([page['kind'] for page in studio['pages']], ['now', 'uses', 'press'])
        self.assertTrue(all(not page['enabled'] and page['revision'] == 0 for page in studio['pages']))
        self.assertEqual(self.post('/api/v1/admin/site-pages', self.page_body()).status_code, 200)
        self.assertEqual(self.client.get('/api/v1/public/pages/text/now').status_code, 404)
        self.assertNotIn('now', self.site()['navigation'])
        self.assertNotIn('now', [item['key'] for item in self.site()['chrome']['footer_links']])
        response = self.post('/api/v1/admin/site-pages', self.page_body(expected_revision=1, enabled=True))
        self.assertEqual(response.status_code, 200, response.content)
        page = self.client.get('/api/v1/public/pages/text/now').json()
        self.assertEqual(page['title'], 'Now')
        self.assertIn('<h2 id="december-focus">December focus</h2>', page['safe_html'])
        self.assertEqual(page['meta_description'], 'December focus Teaching the second AiCE cohort.')
        self.assertIn('now', self.site()['navigation'])
        footer = {item['key']: item for item in self.site()['chrome']['footer_links']}
        self.assertEqual(footer['now']['href'], '/now')
        self.assertEqual(self.client.get('/api/v1/public/pages/text/uses').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/pages/text/admin').status_code, 404)

    def test_page_validation_conflict_and_permissions(self):
        script = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
            {'type': 'text', 'text': 'x', 'marks': [{'type': 'link', 'attrs': {'href': 'javascript:alert(1)'}}]}]}]}
        self.assertEqual(self.post('/api/v1/admin/site-pages', self.page_body(body=script)).status_code, 400)
        self.assertEqual(self.post('/api/v1/admin/site-pages', self.page_body(kind='blog')).status_code, 400)
        self.assertFalse(SitePage.objects.exists())
        self.assertEqual(self.post('/api/v1/admin/site-pages', self.page_body()).status_code, 200)
        self.assertEqual(self.post('/api/v1/admin/site-pages', self.page_body()).status_code, 409)
        for path in ('/api/v1/admin/site-pages', '/api/v1/admin/site-text'):
            self.assertEqual(APIClient().get(f'{path}?profile={self.profile.pk}').status_code, 403)
            self.assertEqual(APIClient().post(path, {}, format='json').status_code, 403)
