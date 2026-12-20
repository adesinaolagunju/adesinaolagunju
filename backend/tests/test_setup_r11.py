"""Phase R11 part 3: the first-run setup wizard (token gate, system check, creating the owner and the first profile)."""
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from core.content_services import create_profile
from core.features import features_for
from core.models import HomeLayout, SiteProfile, SiteSettings, SiteTheme, SocialLink
from core.site_profile import public_site_profile

TOKEN = 'setup-token-for-tests-0123456789abcdefghij'
STATUS, CHECK, COMPLETE = '/api/v1/admin/setup/status', '/api/v1/admin/setup/check', '/api/v1/admin/setup/complete'


def answers(**changes):
    return {'token': TOKEN, 'username': 'newowner', 'email': 'owner@example.com', 'password': 'a long Passphrase 4 setup',
            'display_name': 'Ada Example', 'headline': 'Engineer and teacher', 'bio': 'I build things.',
            'location': 'Lagos, Nigeria', 'purposes': ['clients', 'speak'], 'theme': 'ocean',
            'contact_email': 'hello@example.com', 'show_contact_email': True, 'whatsapp_number': '+234 801 234 5678',
            'social': [{'platform': 'linkedin', 'url': 'https://www.linkedin.com/in/ada-example'}], 'go_live': True, **changes}


@override_settings(ALLOWED_HOSTS=['testserver'], SETUP_TOKEN=TOKEN, CLOUDINARY_CLOUD_NAME='', RESEND_API_KEY='')
class SetupWizardTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET}

    def post(self, path, body):
        return self.client.post(path, body, format='json', **self.headers)

    def test_every_endpoint_needs_the_internal_secret(self):
        self.assertEqual(self.client.get(STATUS).status_code, 403)
        self.assertEqual(self.client.post(CHECK, {'token': TOKEN}, format='json').status_code, 403)
        self.assertEqual(self.client.post(COMPLETE, answers(), format='json').status_code, 403)
        self.assertFalse(get_user_model().objects.exists())

    def test_status_is_open_only_on_a_fresh_database_with_a_long_enough_token(self):
        self.assertEqual(self.client.get(STATUS, **self.headers).json(), {'state': 'open'})
        with override_settings(SETUP_TOKEN='short'):
            self.assertEqual(self.client.get(STATUS, **self.headers).json(), {'state': 'unconfigured'})
        with override_settings(SETUP_TOKEN=''):
            response = self.post(CHECK, {'token': ''})
            self.assertEqual((response.status_code, response.json()['state']), (403, 'unconfigured'))
        get_user_model().objects.create_user(username='plain', password='pw')  # a non-owner account does not close it
        self.assertEqual(self.client.get(STATUS, **self.headers).json(), {'state': 'open'})

    def test_a_wrong_token_is_refused_and_reveals_nothing(self):
        response = self.post(CHECK, {'token': TOKEN + 'x'})
        self.assertEqual(response.status_code, 403)
        self.assertNotIn('checks', response.json())
        self.assertEqual(self.post(COMPLETE, answers(token='wrong')).status_code, 403)
        self.assertEqual(self.post(COMPLETE, answers(token=None)).status_code, 403)
        self.assertFalse(get_user_model().objects.filter(is_superuser=True).exists())

    def test_the_check_shows_ticks_and_the_choices_but_never_a_secret(self):
        with override_settings(RESEND_API_KEY='re_secret_value', DEFAULT_FROM_EMAIL='site@example.com'):
            response = self.post(CHECK, {'token': TOKEN})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        checks = {item['key']: item['ok'] for item in response.json()['checks']}
        self.assertEqual((checks['database'], checks['media'], checks['email']), (True, False, True))
        self.assertNotIn('re_secret_value', response.content.decode())
        self.assertNotIn(TOKEN, response.content.decode())
        self.assertIn('ocean', [item['key'] for item in response.json()['themes']])
        self.assertIn('clients', [item['key'] for item in response.json()['purposes']])

    def test_complete_creates_the_owner_and_a_live_primary_profile_from_the_answers(self):
        response = self.post(COMPLETE, answers())
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json(), {'username': 'newowner', 'profile': {'slug': 'ada-example', 'status': 'published'}})
        user = get_user_model().objects.get(username='newowner')
        self.assertTrue(user.is_superuser and user.is_staff and user.check_password('a long Passphrase 4 setup'))
        profile = SiteProfile.objects.get()
        self.assertTrue(profile.is_primary)
        self.assertEqual((profile.display_name, profile.headline, profile.owner), ('Ada Example', 'Engineer and teacher', user))
        self.assertEqual(public_site_profile(), profile)
        site = SiteSettings.objects.get(profile=profile)
        self.assertEqual((site.status, site.contact_email, site.show_contact_email, site.whatsapp_number, site.show_whatsapp,
                          site.location, site.show_location),
                         ('published', 'hello@example.com', True, '+2348012345678', True, 'Lagos, Nigeria', True))
        self.assertEqual(SiteTheme.objects.get(profile=profile).preset, 'ocean')
        self.assertEqual(SiteTheme.objects.get(profile=profile).versions.count(), 1)
        features = features_for(profile)
        self.assertTrue(features['testimonials'] and features['faq'] and features['speaking_page'])
        self.assertFalse(features['library'] or features['awards'])
        enabled = [entry['kind'] for entry in HomeLayout.objects.get(profile=profile).sections if entry['enabled']]
        self.assertEqual(enabled[:3], ['highlights', 'stats', 'services'])  # the consultant preset
        link = SocialLink.objects.get(profile=profile)
        self.assertEqual((link.platform, link.status, link.is_primary), ('linkedin', 'published', True))
        # Closed for good: the same token can never be used again.
        self.assertEqual(self.client.get(STATUS, **self.headers).json(), {'state': 'closed'})
        again = self.post(COMPLETE, answers(username='intruder'))
        self.assertEqual((again.status_code, again.json()['state']), (403, 'closed'))
        self.assertEqual(self.post(CHECK, {'token': TOKEN}).status_code, 403)
        self.assertFalse(get_user_model().objects.filter(username='intruder').exists())

    def test_keep_private_makes_a_draft_the_public_site_does_not_show(self):
        response = self.post(COMPLETE, answers(go_live=False, purposes=[], social=[], show_contact_email=False))
        self.assertEqual(response.status_code, 201, response.content)
        profile = SiteProfile.objects.get()
        self.assertEqual((profile.status, profile.is_primary), ('draft', True))
        self.assertIsNone(public_site_profile())
        self.assertFalse(any(features_for(profile).values()))

    def test_bad_answers_are_refused_with_field_messages_and_nothing_is_created(self):
        cases = {
            'password': {'password': 'password'},
            'username': {'username': 'bad name!'},
            'whatsapp_number': {'whatsapp_number': '12'},
            'contact_email': {'contact_email': '', 'show_contact_email': True},
            'social': {'social': [{'platform': 'github', 'url': 'https://example.com/not-github'}]},
            'theme': {'theme': 'neon'},
            'purposes': {'purposes': ['rule-the-world']},
            'display_name': {'display_name': '!!!'},
        }
        for field, change in cases.items():
            with self.subTest(field=field):
                cache.clear()
                response = self.post(COMPLETE, answers(**change))
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn(field, response.json()['fields'], response.content)
        self.assertFalse(get_user_model().objects.exists() or SiteProfile.objects.exists())
        cache.clear()
        response = self.post(COMPLETE, answers(password='password', social=[{'platform': 'github', 'url': 'https://example.com/x'}]))
        fields = response.json()['fields']
        self.assertTrue(any('common' in message for message in fields['password']), fields)  # Django's own rule, readable
        self.assertTrue(fields['social'][0].startswith('Link 1: '), fields)
        self.assertNotIn('a long Passphrase', response.content.decode())

    def test_an_existing_profile_or_owner_closes_setup(self):
        owner = get_user_model().objects.create_superuser(username='owner', password='pw')
        self.assertEqual(self.client.get(STATUS, **self.headers).json(), {'state': 'closed'})
        owner.is_superuser = False
        owner.save()
        create_profile(actor=get_user_model().objects.create_superuser(username='tmp', password='pw'), slug='old', display_name='Old')
        get_user_model().objects.filter(username='tmp').update(is_superuser=False)
        self.assertEqual(self.client.get(STATUS, **self.headers).json(), {'state': 'closed'})

    def test_the_state_is_checked_again_inside_the_lock(self):
        # Another browser finished setup between the token check and the transaction: nothing is created.
        with mock.patch('core.setup_views.setup_state', side_effect=['open', 'closed']):
            response = self.post(COMPLETE, answers())
        self.assertEqual(response.status_code, 403)
        self.assertFalse(get_user_model().objects.exists() or SiteProfile.objects.exists())

    def test_requests_are_rate_limited(self):
        statuses = [self.post(CHECK, {'token': 'wrong'}).status_code for _ in range(12)]
        self.assertIn(429, statuses)


class ResumeFilenameTests(TestCase):
    def test_the_pdf_is_named_after_the_profile(self):
        from core.career_views import resume_filename
        self.assertEqual(resume_filename('Adesina Olagunju'), 'Adesina-Olagunju-Resume.pdf')
        self.assertEqual(resume_filename('Zoë  O\'Brien-Smith'), 'Zoe-O-Brien-Smith-Resume.pdf')
        self.assertEqual(resume_filename('"; rm -rf / \r\n'), 'rm-rf-Resume.pdf')
        self.assertEqual(resume_filename('李雷'), 'Resume.pdf')
        self.assertEqual(resume_filename(''), 'Resume.pdf')
        self.assertLessEqual(len(resume_filename('x' * 500)), 71)

    @override_settings(ALLOWED_HOSTS=['testserver'])
    def test_the_public_pdf_sends_that_name(self):
        from datetime import timedelta
        from django.utils import timezone
        from tests.helpers import publish_site_settings
        owner = get_user_model().objects.create_superuser(username='pdf-owner', password='pw')
        pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}
        profile = create_profile(actor=owner, slug='ada', display_name='Ada Example', **pub)
        publish_site_settings(profile=profile, show_resume=True, **pub)
        response = APIClient().get('/api/v1/public/resume/ada/pdf')
        self.assertEqual(response.status_code, 200, response.content[:200])
        self.assertEqual(response['Content-Disposition'], 'inline; filename="Ada-Example-Resume.pdf"')
