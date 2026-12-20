"""Phase R11 part 2: the primary profile, Settings › Site (profiles and email), and deleting a profile."""
import importlib
import os
from datetime import timedelta
from unittest import mock

from django.apps import apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.contact_views import notification_receiver
from core.content_services import create_profile
from core.models import (AdminSession, CareerOrganization, ContentAudit, Experience, IdentitySection, MediaAsset, MediaUsage,
                         SiteProfile, SiteSettings, Skill, SkillGroup)
from core.site_profile import primary_profile, public_site_profile
from tests.helpers import publish_site_settings

SITE, DELIVERY = '/api/v1/admin/site', '/api/v1/admin/site/delivery'
migration = importlib.import_module('core.migrations.0049_primary_profile_and_notification_email')


@override_settings(ALLOWED_HOSTS=['testserver'], CONTACT_RECEIVER_EMAIL='owner@example.com', RESEND_API_KEY='', DEFAULT_FROM_EMAIL='site@example.com')
class SiteAdminTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='site-owner', password='pw')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=2)}
        self.main = create_profile(actor=self.owner, slug='main', display_name='Main Owner', **self.pub)
        publish_site_settings(profile=self.main, **self.pub)
        self.debug = create_profile(actor=self.owner, slug='debug-1', display_name='Debug One', **self.pub)
        publish_site_settings(profile=self.debug, **self.pub)
        SiteProfile.objects.filter(pk=self.main.pk).update(is_primary=True)
        self.main.refresh_from_db()
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET, 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.client = APIClient()

    def test_the_migration_keeps_the_profile_the_site_already_shows(self):
        SiteProfile.objects.update(is_primary=False)
        with mock.patch.dict(os.environ, {'SITE_PROFILE_SLUG': 'debug-1'}):
            migration.choose_primary(apps, None)
        self.assertEqual(list(SiteProfile.objects.filter(is_primary=True).values_list('slug', flat=True)), ['debug-1'])
        SiteProfile.objects.update(is_primary=False)
        with mock.patch.dict(os.environ, {'SITE_PROFILE_SLUG': ''}):
            migration.choose_primary(apps, None)
        self.assertEqual(list(SiteProfile.objects.filter(is_primary=True).values_list('slug', flat=True)), ['main'])  # oldest published
        # The oldest profile is skipped while it is a draft.
        SiteProfile.objects.update(is_primary=False)
        SiteProfile.objects.filter(pk=self.main.pk).update(status='draft')
        with mock.patch.dict(os.environ, {'SITE_PROFILE_SLUG': ''}):
            migration.choose_primary(apps, None)
        self.assertEqual(list(SiteProfile.objects.filter(is_primary=True).values_list('slug', flat=True)), ['debug-1'])

    def test_the_public_site_shows_the_primary_profile_and_never_falls_back_to_another(self):
        self.assertEqual(public_site_profile(), self.main)
        self.assertEqual(self.client.get('/api/v1/public/primary-profile').json(), {'slug': 'main'})
        self.assertEqual(self.client.get('/api/v1/public/homepage').json()['name'], 'Main Owner')
        SiteProfile.objects.filter(pk=self.main.pk).update(is_primary=False)
        SiteProfile.objects.filter(pk=self.debug.pk).update(is_primary=True)
        self.assertEqual(self.client.get('/api/v1/public/homepage').json()['name'], 'Debug One')
        # A primary profile that is a draft shows nothing, not some other profile.
        SiteProfile.objects.filter(pk=self.debug.pk).update(status='draft')
        self.assertIsNone(public_site_profile())
        self.assertEqual(self.client.get('/api/v1/public/primary-profile').status_code, 404)
        # Before any profile is primary: the oldest published one, as before.
        SiteProfile.objects.update(is_primary=False)
        self.assertEqual(public_site_profile(), self.main)

    def test_the_studio_always_edits_the_primary_profile_first(self):
        SiteProfile.objects.filter(pk=self.main.pk).update(is_primary=False)
        SiteProfile.objects.filter(pk=self.debug.pk).update(is_primary=True)
        SiteProfile.objects.filter(pk=self.main.pk).update(updated_at=timezone.now() + timedelta(minutes=1))  # updated last, still not first
        results = self.client.get('/api/v1/admin/profiles', **self.headers).json()['results']
        self.assertEqual([(row['slug'], row['is_primary']) for row in results], [('debug-1', True), ('main', False)])
        self.assertEqual(primary_profile(), SiteProfile.objects.get(slug='debug-1'))

    def test_site_lists_profiles_with_their_content_and_email_settings_without_secrets(self):
        Experience.objects.create(owner=self.owner, profile=self.debug, role='Tester', slug='tester', start_precision='year', start_year=2020)
        data = self.client.get(SITE, **self.headers).json()
        self.assertEqual([(row['slug'], row['is_primary'], row['live'], row['total']) for row in data['profiles']],
                         [('main', True, True, 0), ('debug-1', False, True, 1)])
        self.assertEqual(data['delivery'], {'notification_email': '', 'environment_receiver': 'o•••@example.com', 'receiver_source': 'environment',
                                            'sending_configured': False, 'sender': 'site@example.com', 'has_settings': True})

    def test_make_primary_needs_a_published_profile_and_the_current_revision(self):
        url = f'{SITE}/profiles/{self.debug.pk}/primary'
        self.assertEqual(self.client.post(url, {'expected_revision': self.debug.revision + 5}, format='json', **self.headers).status_code, 409)
        draft = create_profile(actor=self.owner, slug='draft-one', display_name='Draft')
        refused = self.client.post(f'{SITE}/profiles/{draft.pk}/primary', {'expected_revision': draft.revision}, format='json', **self.headers)
        self.assertEqual(refused.status_code, 400)
        self.assertIn('Publish this profile first', refused.json()['error'])
        done = self.client.post(url, {'expected_revision': self.debug.revision}, format='json', **self.headers)
        self.assertEqual(done.status_code, 200, done.content)
        self.assertEqual(list(SiteProfile.objects.filter(is_primary=True).values_list('slug', flat=True)), ['debug-1'])
        self.assertTrue(ContentAudit.objects.filter(event='made-primary', entity_id=self.debug.pk).exists())

    def test_delete_removes_a_profile_and_everything_in_it_but_never_the_primary_one(self):
        org = CareerOrganization.objects.create(owner=self.owner, profile=self.debug, name='Acme', slug='acme')
        Experience.objects.create(owner=self.owner, profile=self.debug, organization=org, role='Dev', slug='dev', start_precision='year', start_year=2020)
        group = SkillGroup.objects.create(owner=self.owner, profile=self.debug, name='G', slug='g')
        Skill.objects.create(owner=self.owner, profile=self.debug, group=group, name='S', slug='s')
        IdentitySection.objects.create(owner=self.owner, profile=self.debug, kind='chapter', slug='c', title='C')
        ContentAudit.objects.create(actor=self.owner, profile=self.debug, event='updated', revision=1)
        asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'd' * 32, resource_type='image', width=10, height=10,
                                          format='png', size=100, alt='Portrait', visibility='public', checksum='d' * 64, upload_status='ready')
        MediaUsage.objects.create(asset=asset, content_type='core.siteprofile', object_id=self.debug.pk, role='portrait')
        Experience.objects.create(owner=self.owner, profile=self.main, role='Keep', slug='keep', start_precision='year', start_year=2020)
        url = f'{SITE}/profiles/{self.debug.pk}'

        primary = self.client.delete(f'{SITE}/profiles/{self.main.pk}', {'expected_revision': self.main.revision, 'confirm_slug': 'main'}, format='json', **self.headers)
        self.assertEqual(primary.status_code, 400)
        self.assertIn('This is the primary profile', primary.json()['error'])
        wrong = self.client.delete(url, {'expected_revision': self.debug.revision, 'confirm_slug': 'debug'}, format='json', **self.headers)
        self.assertEqual((wrong.status_code, wrong.json()['error']), (400, 'Type “debug-1” to confirm.'))
        self.assertEqual(self.client.delete(url, {'expected_revision': 99, 'confirm_slug': 'debug-1'}, format='json', **self.headers).status_code, 409)

        done = self.client.delete(url, {'expected_revision': self.debug.revision, 'confirm_slug': 'debug-1'}, format='json', **self.headers)
        self.assertEqual(done.status_code, 200, done.content)
        self.assertFalse(SiteProfile.objects.filter(slug='debug-1').exists())
        for model in (Experience, CareerOrganization, Skill, SkillGroup, IdentitySection, ContentAudit, SiteSettings):
            with self.subTest(model=model.__name__):
                self.assertFalse(model.objects.filter(profile_id=self.debug.pk).exists())
        self.assertFalse(MediaUsage.objects.filter(object_id=self.debug.pk, content_type='core.siteprofile').exists())
        self.assertTrue(MediaAsset.objects.filter(pk=asset.pk).exists())   # the image stays in the library
        self.assertTrue(Experience.objects.filter(profile=self.main, slug='keep').exists())
        self.assertEqual([row['slug'] for row in done.json()['profiles']], ['main'])

    def test_new_messages_go_to_the_studio_address_or_the_environment_one(self):
        self.assertEqual(notification_receiver(), 'owner@example.com')
        bad = self.client.patch(DELIVERY, {'notification_email': 'not-an-email'}, format='json', **self.headers)
        self.assertEqual(bad.status_code, 400)
        self.assertIn('Enter an email address', bad.json()['error'])
        done = self.client.patch(DELIVERY, {'notification_email': 'inbox@example.org'}, format='json', **self.headers)
        self.assertEqual(done.status_code, 200)
        self.assertEqual(done.json()['delivery']['receiver_source'], 'studio')
        self.assertEqual(notification_receiver(), 'inbox@example.org')
        self.client.patch(DELIVERY, {'notification_email': ''}, format='json', **self.headers)
        self.assertEqual(notification_receiver(), 'owner@example.com')

    def test_anonymous_callers_get_nothing(self):
        self.assertEqual(self.client.get(SITE).status_code, 403)
        self.assertEqual(self.client.patch(DELIVERY, {'notification_email': 'x@example.com'}, format='json').status_code, 403)
