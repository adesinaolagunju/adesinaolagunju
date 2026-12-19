"""Phases R1 (theme) and R2 (social platforms)."""
import importlib
import re
from datetime import timedelta
from pathlib import Path

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core import theme as engine
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, ContentAudit, SiteSettings, SiteTheme, SiteThemeVersion, SocialLink
from core.social_platforms import PLATFORMS, guess_platform, url_error, url_from_handle

LAUNCH_CSS = {  # frontend/app/globals.css before R1: the Original preset must reproduce these exactly.
    'primary': '#14213D', 'accent': '#167D4B', 'accent_hover': '#11663D', 'highlight': '#E5B45A', 'bg': '#FAFAF7',
    'text': '#252A32', 'muted': '#5B616B', 'line': '#E3E1D9', 'surface': '#FFFFFF', 'surface_muted': '#F3F2EC',
    'border': '#687585', 'link': '#167D4B', 'focus': '#167D4B', 'on_accent': '#FAFAF7', 'on_primary': '#FAFAF7',
    'heading': '#14213D', 'on_highlight': '#14213D',
    # Phase R3: the launch stylesheet's fixed error, success and warning colours became theme tokens.
    'danger': '#A12D2D', 'success': '#11663D', 'warning': '#8A5D10',
}


def preset_values(key):
    preset = engine.PRESETS[key]
    return {'preset': key, **preset['base'], **preset['fonts'], 'dark_overrides': {}, 'allow_dark_mode': True}


class ThemeEngineTests(SimpleTestCase):
    def test_contrast_of_known_pairs(self):
        self.assertAlmostEqual(engine.contrast('#FFFFFF', '#000000'), 21.0, places=2)
        self.assertAlmostEqual(engine.contrast('#777777', '#777777'), 1.0, places=2)

    def test_every_preset_passes_in_light_and_dark(self):
        self.assertGreaterEqual(len(engine.PRESETS), 3)
        for key in engine.PRESETS:
            with self.subTest(preset=key):
                values = preset_values(key)
                self.assertEqual(engine.validation_errors(values), {})
                built = engine.build(values)
                for mode in ('light', 'dark'):
                    self.assertTrue(all(row['ok'] for row in built['report'][mode]), (key, mode))
                    self.assertEqual(set(built[mode]), set(engine.TOKEN_KEYS))
                    self.assertTrue(all(engine.HEX.match(value) for value in built[mode].values()))

    def test_original_reproduces_the_launch_stylesheet(self):
        self.assertEqual(engine.PRESETS['original']['name'], 'Original')
        self.assertEqual(engine.light_tokens(preset_values('original')), LAUNCH_CSS)
        self.assertEqual(engine.default_values()['preset'], 'original')

    def test_custom_values_are_derived_and_checked(self):
        values = {**preset_values('original'), 'preset': 'custom', 'accent': '#3DDC84'}  # too light for links on paper
        self.assertEqual(engine.validation_errors(values), {})
        built = engine.build(values)
        self.assertTrue(built['adjusted']['light_link'])
        self.assertGreaterEqual(engine.contrast(built['light']['link'], built['light']['bg']), 4.5)

    def test_unreadable_or_malformed_values_are_rejected(self):
        bad_text = {**preset_values('original'), 'preset': 'custom', 'text': '#BBBBBB'}
        self.assertIn('contrast', engine.validation_errors(bad_text))
        self.assertIn('primary', engine.validation_errors({**preset_values('original'), 'primary': 'red'}))
        self.assertIn('primary', engine.validation_errors({**preset_values('original'),
                                                           'primary': '#123456;}body{x:y'}))
        self.assertIn('heading_font', engine.validation_errors({**preset_values('original'), 'heading_font': 'comic'}))
        self.assertIn('preset', engine.validation_errors({**preset_values('original'), 'preset': 'nope'}))
        self.assertIn('dark_overrides', engine.validation_errors({**preset_values('original'),
                                                                  'dark_overrides': {'focus': '#FFFFFF'}}))
        dark_fail = {**preset_values('original'), 'dark_overrides': {'background': '#F0F0F0', 'text': '#FFFFFF'}}
        errors = engine.validation_errors(dark_fail)
        self.assertTrue(any(message.startswith('Dark mode') for message in errors['contrast']))


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret')
class ThemeApiTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='theme-owner', password='fixture')
        now = timezone.now()
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='theme', display_name='Theme', status='published',
                                      publish_at=now - timedelta(minutes=1))
        self.client = APIClient()

    def save(self, revision, **changes):
        body = {'profile': self.profile.pk, 'expected_revision': revision, **preset_values('original'), **changes}
        return self.client.post('/api/v1/admin/theme', body, format='json', **self.headers)

    def test_public_theme_defaults_to_original_and_hides_unpublished_profiles(self):
        data = self.client.get('/api/v1/public/theme/theme').json()
        self.assertEqual(data['preset'], 'original')
        self.assertEqual(data['light'], LAUNCH_CSS)
        self.assertEqual(data['fonts'], {'heading': 'montserrat', 'body': 'inter', 'reading': 'playfair'})
        self.assertTrue(data['allow_dark_mode'])
        self.profile.status = 'draft'
        self.profile.save()
        self.assertEqual(self.client.get('/api/v1/public/theme/theme').status_code, 404)

    def test_studio_requires_a_superuser(self):
        self.assertEqual(APIClient().get(f'/api/v1/admin/theme?profile={self.profile.pk}').status_code, 403)
        self.assertEqual(APIClient().post('/api/v1/admin/theme', {}, format='json').status_code, 403)
        self.assertEqual(APIClient().post('/api/v1/admin/theme/preview', {}, format='json').status_code, 403)

    def test_save_publishes_versions_audits_and_checks_the_revision(self):
        studio = self.client.get(f'/api/v1/admin/theme?profile={self.profile.pk}', **self.headers).json()
        self.assertEqual(studio['revision'], 0)
        self.assertEqual({preset['key'] for preset in studio['presets']}, set(engine.PRESETS))
        ocean = preset_values('ocean')
        response = self.save(0, **ocean)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['revision'], 1)
        public = self.client.get('/api/v1/public/theme/theme').json()
        self.assertEqual(public['preset'], 'ocean')
        self.assertEqual(public['light']['primary'], '#0B3954')
        self.assertEqual(public['fonts']['heading'], 'sora')
        self.assertEqual(self.save(0).status_code, 409)  # stale revision
        self.assertEqual(SiteThemeVersion.objects.count(), 1)
        self.assertTrue(ContentAudit.objects.filter(entity_type='sitetheme', profile=self.profile).exists())
        restored = self.save(1, **preset_values('original'))
        self.assertEqual(restored.status_code, 200)
        self.assertEqual(self.client.get('/api/v1/public/theme/theme').json()['light'], LAUNCH_CSS)

    def test_save_rejects_failing_contrast_and_preview_reports_it(self):
        response = self.save(0, preset='custom', text='#C8C8C8')
        self.assertEqual(response.status_code, 400)
        self.assertIn('contrast', response.json().get('fields', response.json()))
        self.assertFalse(SiteTheme.objects.exists())
        preview = self.client.post('/api/v1/admin/theme/preview', {**preset_values('original'), 'preset': 'custom',
                                                                  'text': '#C8C8C8'}, format='json', **self.headers)
        self.assertEqual(preview.status_code, 200)
        self.assertTrue(preview.json()['errors'])
        self.assertFalse(SiteTheme.objects.exists())
        malformed = self.client.post('/api/v1/admin/theme/preview', {**preset_values('original'), 'accent': 'url(x)'},
                                     format='json', **self.headers)
        self.assertEqual(malformed.status_code, 400)

    def test_only_the_newest_versions_are_kept(self):
        revision = 0
        for index in range(22):
            key = ('ocean', 'forest')[index % 2]
            response = self.save(revision, **preset_values(key))
            revision = response.json()['revision']
        self.assertEqual(SiteThemeVersion.objects.count(), 20)


class SocialPlatformRegistryTests(SimpleTestCase):
    def test_guess_handle_and_host_rules(self):
        self.assertEqual(guess_platform('https://www.linkedin.com/in/someone/'), 'linkedin')
        self.assertEqual(guess_platform('https://x.com/someone'), 'x')
        self.assertEqual(guess_platform('https://example.org/'), 'website')
        self.assertEqual(url_from_handle('github', '@octo-cat'), ('https://github.com/octo-cat', None))
        self.assertIsNotNone(url_from_handle('github', 'bad handle/../x')[1])
        self.assertIsNotNone(url_from_handle('website', 'me')[1])  # no template: needs a full URL
        self.assertIsNone(url_error('github', 'https://github.com/x'))
        self.assertIsNotNone(url_error('github', 'https://www.linkedin.com/in/x'))
        self.assertIsNotNone(url_error('github', 'https://evilgithub.com/x'))
        self.assertIsNotNone(url_error('website', 'javascript:alert(1)'))
        self.assertIsNotNone(url_error('website', 'https://user:pass@example.org'))

    def test_frontend_registry_lists_every_platform(self):
        path = Path(__file__).resolve().parents[2] / 'frontend' / 'lib' / 'social-platforms.ts'
        if not path.exists():
            self.skipTest('frontend not checked out')
        source = path.read_text()
        block = source[source.index('export const PLATFORMS'):source.index('\n};', source.index('export const PLATFORMS'))]
        keys = set(re.findall(r'^\s{2}([a-z_]+): \{', block, re.MULTILINE))
        self.assertEqual(keys, set(PLATFORMS))


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret')
class SocialLinkPlatformApiTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='social-owner', password='fixture')
        now = timezone.now()
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='social', display_name='Social', status='published',
                                      publish_at=now - timedelta(minutes=1))
        settings = SiteSettings.objects.get(profile=self.profile)
        settings.status, settings.publish_at, settings.show_social_links = 'published', now - timedelta(minutes=1), True
        settings.save()
        self.client = APIClient()

    def create(self, **body):
        payload = {'profile': self.profile.pk, 'slug': body.pop('slug', 'link'), 'position': 0, 'status': 'published',
                   'publish_at': None, **body}
        return self.client.post('/api/v1/admin/social-links', payload, format='json', **self.headers)

    def test_handle_builds_the_url_and_hosts_are_enforced(self):
        created = self.create(slug='gh', platform='github', handle='@octocat', url='')
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(created.json()['url'], 'https://github.com/octocat')
        self.assertEqual(created.json()['label'], '')
        wrong = self.create(slug='wrong', platform='github', url='https://www.linkedin.com/in/x/')
        self.assertEqual(wrong.status_code, 400)
        self.assertIn('url', wrong.json().get('fields', wrong.json()))
        unknown = self.create(slug='unknown', platform='myspace', url='https://example.org')
        self.assertEqual(unknown.status_code, 400)
        listing = self.client.get(f'/api/v1/admin/social-links?profile={self.profile.pk}', **self.headers).json()
        self.assertEqual({item['key'] for item in listing['platforms']}, set(PLATFORMS))

    def test_public_payload_carries_platform_placements_and_label_fallback(self):
        self.create(slug='in', platform='linkedin', url='https://www.linkedin.com/in/someone/', show_in_hero=True,
                    is_primary=True)
        self.create(slug='site', platform='website', url='https://example.org/', label='Portfolio',
                    show_in_footer=False)
        links = self.client.get('/api/v1/public/site-settings/social').json()['social_links']
        linkedin = next(link for link in links if link['slug'] == 'in')
        self.assertEqual(linkedin['platform'], 'linkedin')
        self.assertEqual(linkedin['label'], 'LinkedIn')
        self.assertEqual(linkedin['placements'], ['footer', 'contact', 'hero'])
        self.assertTrue(linkedin['primary'])
        site = next(link for link in links if link['slug'] == 'site')
        self.assertEqual((site['label'], site['placements']), ('Portfolio', ['contact']))

    def test_patch_without_new_fields_keeps_them(self):
        item = self.create(slug='x', platform='x', url='https://x.com/someone', show_in_hero=True).json()
        response = self.client.patch(f"/api/v1/admin/social-links/{item['id']}", {
            'expected_revision': item['revision'], 'slug': 'x', 'label': 'Follow me', 'url': 'https://x.com/other',
            'position': 1, 'status': 'published', 'publish_at': None}, format='json', **self.headers)
        self.assertEqual(response.status_code, 200, response.content)
        link = SocialLink.objects.get(pk=item['id'])
        self.assertEqual((link.platform, link.show_in_hero, link.label), ('x', True, 'Follow me'))
        moved = self.client.patch(f"/api/v1/admin/social-links/{item['id']}", {
            'expected_revision': link.revision, 'slug': 'x', 'label': '', 'url': 'https://www.instagram.com/someone/',
            'position': 1, 'status': 'published', 'publish_at': None}, format='json', **self.headers)
        self.assertEqual(moved.status_code, 400)  # an Instagram address on an X link

    def test_migration_guesses_platforms_from_existing_urls(self):
        rows = {
            'a': 'https://www.linkedin.com/in/someone/', 'b': 'https://github.com/someone', 'c': 'https://x.com/s',
            'd': 'https://www.instagram.com/s/', 'e': 'https://www.tiktok.com/@s', 'f': 'https://www.facebook.com/s',
            'g': 'https://example.org/',
        }
        for slug, url in rows.items():
            SocialLink.objects.create(profile=self.profile, owner=self.owner, slug=slug, label=slug, url=url)
        migration = importlib.import_module('core.migrations.0042_site_theme_and_social_platforms')
        migration.guess_platforms(django_apps, None)
        self.assertEqual(dict(SocialLink.objects.values_list('slug', 'platform')), {
            'a': 'linkedin', 'b': 'github', 'c': 'x', 'd': 'instagram', 'e': 'tiktok', 'f': 'facebook', 'g': 'website'})
