"""Phase R4: header, footer and menu settings."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core import chrome as rules
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, ContentAudit, IdentitySection, SiteChrome, SiteSettings

ALL_KEYS = set(rules.PAGES) - {'now', 'uses', 'press', 'speaking', 'library'}  # R6/R10 pages appear only when switched on


class ChromeRulesTests(SimpleTestCase):
    def test_defaults_reproduce_the_launch_menu(self):
        data = rules.public_chrome([], rules.DEFAULT_SETTINGS, ALL_KEYS, 'Headline')
        self.assertEqual([item['label'] for item in data['header']], ['About', 'Work', 'Services', 'Insights', 'Gallery', 'Contact'])
        self.assertEqual(data['more'], [])
        self.assertEqual([item['label'] for item in data['footer_links']],
                         ['About', 'Work', 'Services', 'Insights', 'Gallery', 'Contact', 'Experience', 'Initiatives'])
        self.assertIsNone(data['cta'])
        self.assertIsNone(data['availability'])
        self.assertEqual(data['footer'], {'tagline': 'Headline', 'cta': None, 'note': '', 'time_zone': None, 'back_to_top': True})

    def test_labels_locations_custom_links_and_unpublished_pages(self):
        navigation = [
            {'key': 'work', 'location': 'header', 'label': 'Portfolio'},
            {'key': 'gallery', 'location': 'more', 'label': ''},
            {'key': 'services', 'location': 'hidden', 'label': ''},
            {'key': 'custom', 'location': 'footer', 'label': 'Newsletter', 'url': 'https://example.org/n', 'new_tab': True},
        ]
        data = rules.public_chrome(navigation, rules.DEFAULT_SETTINGS, ALL_KEYS - {'about'})
        self.assertEqual([item['label'] for item in data['header']], ['Portfolio', 'Insights', 'Contact'])  # about: no content
        self.assertEqual([item['href'] for item in data['more']], ['/gallery'])
        footer = {item['label']: item for item in data['footer_links']}
        self.assertNotIn('Services', footer)
        self.assertEqual(footer['Newsletter'], {'key': 'custom', 'label': 'Newsletter', 'href': 'https://example.org/n',
                                                'external': True, 'new_tab': True})
        self.assertEqual(footer['Portfolio']['href'], '/work')  # the URL never changes with the label

    def test_links_are_restricted_to_safe_schemes(self):
        for good in ('/contact', 'https://cal.com/me', 'mailto:me@example.org', 'tel:+2348000000000'):
            self.assertIsNone(rules.link_error(good), good)
        for bad in ('javascript:alert(1)', '//evil.example', 'data:text/html,x', 'https://user:pw@example.org', 'ftp://x.org', ''):
            self.assertIsNotNone(rules.link_error(bad), bad)

    def test_navigation_validation(self):
        self.assertEqual(rules.navigation_errors(rules.DEFAULT_NAVIGATION), [])
        too_many = [{'key': 'custom', 'location': 'header', 'label': f'L{i}', 'url': f'/x{i}'} for i in range(8)]
        self.assertTrue(any('room for 7' in error for error in rules.navigation_errors(too_many)))
        self.assertTrue(rules.navigation_errors([{'key': 'about', 'location': 'header'}, {'key': 'about', 'location': 'footer'}]))
        self.assertTrue(rules.navigation_errors([{'key': 'blog', 'location': 'header'}]))
        self.assertTrue(rules.navigation_errors([{'key': 'about', 'location': 'sidebar'}]))
        self.assertTrue(rules.navigation_errors([{'key': 'about', 'location': 'header', 'onclick': 'x'}]))
        self.assertTrue(rules.navigation_errors([{'key': 'custom', 'location': 'footer', 'label': 'X', 'url': 'javascript:1'}]))
        self.assertTrue(rules.navigation_errors([{'key': 'custom', 'location': 'footer', 'label': '', 'url': '/x'}]))


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret')
class SiteChromeApiTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='chrome-owner', password='fixture')
        now = timezone.now()
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='chrome', display_name='Chrome', headline='Builder',
                                      bio='Bio.', status='published', publish_at=now - timedelta(minutes=1))
        settings = SiteSettings.objects.get(profile=self.profile)
        settings.status, settings.publish_at = 'published', now - timedelta(minutes=1)
        settings.save()
        self.client = APIClient()

    def save(self, revision, **changes):
        body = {'profile': self.profile.pk, 'expected_revision': revision, **rules.DEFAULT_SETTINGS,
                'navigation': rules.DEFAULT_NAVIGATION, **changes}
        return self.client.post('/api/v1/admin/site-chrome', body, format='json', **self.headers)

    def test_public_site_payload_carries_the_default_chrome(self):
        chrome = self.client.get('/api/v1/public/site-settings/chrome').json()['chrome']
        # Only About (bio) and Contact have content in this fixture.
        self.assertEqual([item['key'] for item in chrome['header']], ['about', 'contact'])
        self.assertEqual(chrome['footer']['tagline'], 'Builder')

    def test_studio_is_superuser_only(self):
        self.assertEqual(APIClient().get(f'/api/v1/admin/site-chrome?profile={self.profile.pk}').status_code, 403)
        self.assertEqual(APIClient().post('/api/v1/admin/site-chrome', {}, format='json').status_code, 403)

    def test_save_validates_checks_the_revision_audits_and_publishes(self):
        studio = self.client.get(f'/api/v1/admin/site-chrome?profile={self.profile.pk}', **self.headers).json()
        self.assertEqual(studio['revision'], 0)
        self.assertEqual({page['key']: page['has_content'] for page in studio['pages']}['about'], True)
        self.assertIn('Africa/Lagos', studio['time_zones'])
        response = self.save(0, header_cta_enabled=True, header_cta_label='Hire me', header_cta_href='https://cal.com/me',
                             availability_status='available', show_local_time=True, time_zone='Africa/Lagos',
                             navigation=[{'key': 'about', 'location': 'header', 'label': 'My story'},
                                         {'key': 'contact', 'location': 'footer', 'label': ''}])
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['revision'], 1)
        chrome = self.client.get('/api/v1/public/site-settings/chrome').json()['chrome']
        self.assertEqual([item['label'] for item in chrome['header']], ['My story'])
        self.assertEqual(chrome['cta'], {'label': 'Hire me', 'href': 'https://cal.com/me', 'external': True})
        self.assertEqual(chrome['availability'], {'status': 'available', 'text': 'Available for new projects'})
        self.assertEqual(chrome['footer']['time_zone'], 'Africa/Lagos')
        self.assertEqual(self.save(0).status_code, 409)
        self.assertTrue(ContentAudit.objects.filter(entity_type='sitechrome', profile=self.profile).exists())
        # Built-in pages the stored list does not mention come back at their launch place.
        stored = SiteChrome.objects.get(profile=self.profile).navigation
        self.assertEqual([item['key'] for item in stored], ['about', 'contact'])

    def test_invalid_values_are_rejected_with_field_errors(self):
        cases = [
            {'header_cta_enabled': True, 'header_cta_href': 'javascript:alert(1)'},
            {'time_zone': 'Mars/Olympus'},
            {'availability_status': 'maybe'},
            {'footer_note': 'x' * 121},
            {'navigation': [{'key': 'about', 'location': 'header', 'label': '<b>' * 20}]},
            {'show_back_to_top': 'yes'},
        ]
        for case in cases:
            with self.subTest(case=list(case)):
                response = self.save(0, **case)
                self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(SiteChrome.objects.exists())

    def test_an_unpublished_page_stays_hidden_even_in_the_header(self):
        IdentitySection.objects.all().delete()
        self.profile.bio = ''
        self.profile.save()
        self.save(0, navigation=[{'key': 'about', 'location': 'header', 'label': ''}])
        chrome = self.client.get('/api/v1/public/site-settings/chrome').json()['chrome']
        self.assertEqual([item['key'] for item in chrome['header']], ['contact'])
