from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import DatabaseError, connections
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import RevisionConflict, SlugConflict, create_profile, create_related, update_profile, update_related
from core.models import AdminSession, ContentAudit, IdentitySection, MediaAsset, MediaUsage, ProfileSlug, SiteProfile, SiteSettings, SocialLink
from django.conf import settings as settings_mod


@override_settings(ALLOWED_HOSTS=['testserver'])
class PublicationTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.now = timezone.now()

    def profile(self, slug, **kwargs):
        return create_profile(actor=self.owner, slug=slug, display_name=slug, **kwargs)

    def public_profile(self, slug):
        return self.profile(slug, status='published', approved=True, publish_at=self.now - timedelta(minutes=1))

    def test_lists_details_search_and_nested_modules_filter_private_content(self):
        public = self.public_profile('visible')
        self.profile('draft')
        self.profile('future', status='published', approved=True, publish_at=self.now + timedelta(days=1))
        self.profile('unapproved', status='published', approved=False, publish_at=self.now)
        self.profile('archived', status='archived', approved=True, publish_at=self.now)
        config = SiteSettings.objects.get(profile=public)
        config.owner = self.owner; config.status = 'published'; config.approved = True
        config.publish_at = self.now; config.show_social_links = True; config.save()
        SocialLink.objects.create(owner=self.owner, profile=public, slug='public-link', label='Public',
                                  url='https://example.com', status='published', approved=True, publish_at=self.now)
        SocialLink.objects.create(owner=self.owner, profile=public, slug='draft-link', label='Private',
                                  url='https://example.com')
        result = self.client.get('/api/v1/public/profiles').json()
        self.assertEqual([item['slug'] for item in result['results']], ['visible'])
        item = result['results'][0]
        self.assertEqual([link['slug'] for link in item['social_links']], ['public-link'])
        self.assertNotIn('owner', item)
        self.assertNotIn('approved', item)
        self.assertNotIn('revision', item)
        for slug in ('draft', 'future', 'unapproved', 'archived'):
            self.assertEqual(self.client.get(f'/api/v1/public/profiles/{slug}').status_code, 404)
            self.assertEqual(self.client.get('/api/v1/public/profiles', {'search': slug}).json()['count'], 0)
        self.assertEqual(self.client.get('/api/v1/public/profiles', {'search': 'visible'}).json()['count'], 1)

    def test_slug_redirects_only_to_currently_public_profile(self):
        profile = self.public_profile('old-slug')
        profile = update_profile(profile_id=profile.pk, expected_revision=1, actor=self.owner, changes={'slug': 'new-slug'})
        response = self.client.get('/api/v1/public/profiles/old-slug')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/api/v1/public/profiles/new-slug')
        update_profile(profile_id=profile.pk, expected_revision=profile.revision, actor=self.owner, changes={'status': 'archived'})
        self.assertEqual(self.client.get('/api/v1/public/profiles/old-slug').status_code, 404)

    def test_slug_collision_and_stale_revision(self):
        profile = self.public_profile('first')
        self.public_profile('second')
        with self.assertRaises((SlugConflict, ValidationError)):
            update_profile(profile_id=profile.pk, expected_revision=1, actor=self.owner, changes={'slug': 'second'})
        updated = update_profile(profile_id=profile.pk, expected_revision=1, actor=self.owner, changes={'headline': 'changed'})
        self.assertEqual(updated.revision, 2)
        with self.assertRaises(RevisionConflict):
            update_profile(profile_id=profile.pk, expected_revision=1, actor=self.owner, changes={'headline': 'stale'})
        self.assertEqual(SiteProfile.objects.get(pk=profile.pk).headline, 'changed')

    def test_historic_slug_cannot_be_reused_and_draft_slugs_do_not_redirect(self):
        profile = self.public_profile('formerly-public')
        update_profile(profile_id=profile.pk, expected_revision=1, actor=self.owner, changes={'slug': 'current'})
        with self.assertRaises(SlugConflict):
            self.profile('formerly-public')
        draft = self.profile('old-draft')
        update_profile(profile_id=draft.pk, expected_revision=1, actor=self.owner, changes={
            'slug': 'new-draft', 'status': 'published', 'approved': True, 'publish_at': self.now,
        })
        self.assertEqual(self.client.get('/api/v1/public/profiles/old-draft').status_code, 404)

    def test_atomic_rollback_includes_slug_and_audit(self):
        profile = self.public_profile('before')
        with patch('core.content_services.ContentAudit.objects.create', side_effect=RuntimeError('failure')):
            with self.assertRaises(RuntimeError):
                update_profile(profile_id=profile.pk, expected_revision=1, actor=self.owner, changes={'slug': 'after'})
        profile.refresh_from_db()
        self.assertEqual((profile.slug, profile.revision), ('before', 1))
        self.assertFalse(ProfileSlug.objects.filter(slug='after').exists())
        self.assertEqual(ContentAudit.objects.filter(profile=profile).count(), 1)

    def test_related_content_updates_are_revisioned_and_audited(self):
        profile = self.public_profile('related')
        config = SiteSettings.objects.get(profile=profile)
        config = update_related(model=SiteSettings, content_id=config.pk, expected_revision=config.revision, actor=self.owner,
                                changes={'show_social_links': True})
        self.assertIsNone(self.client.get('/api/v1/public/profiles/related').json()['settings'])
        config = update_related(model=SiteSettings, content_id=config.pk, expected_revision=config.revision, actor=self.owner,
                                changes={'status': 'published', 'approved': True, 'publish_at': self.now})
        self.assertEqual(config.revision, 3)
        self.assertTrue(self.client.get('/api/v1/public/profiles/related').json()['settings']['show_social_links'])
        self.assertEqual(ContentAudit.objects.filter(entity_type='sitesettings', entity_id=config.pk).count(), 2)
        with self.assertRaises(RevisionConflict):
            update_related(model=SiteSettings, content_id=config.pk, expected_revision=1, actor=self.owner,
                           changes={'show_social_links': False})

    def test_non_superuser_cannot_use_mutation_service(self):
        user = get_user_model().objects.create_user(username='reader', password='test-password')
        with self.assertRaises(PermissionDenied):
            create_profile(actor=user, slug='forbidden', display_name='Forbidden')

    def test_create_profile_auto_creates_draft_site_settings(self):
        profile = self.profile('auto-settings')
        settings = SiteSettings.objects.get(profile=profile)
        self.assertEqual(settings.status, 'draft')
        self.assertFalse(settings.approved)
        self.assertIsNone(settings.publish_at)
        self.assertEqual(settings.revision, 1)

    def test_publish_together_requires_superuser_and_updates_both_records(self):
        profile = self.profile('together', status='draft', approved=False, publish_at=None)
        settings = SiteSettings.objects.get(profile=profile)
        path = f'/api/v1/admin/profiles/{profile.pk}/publish-together'
        self.assertNotEqual(self.client.post(path, {}, content_type='application/json').status_code, 200)
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        response = self.client.post(path, {
            'expected_profile_revision': profile.revision,
            'expected_settings_revision': settings.revision,
        }, content_type='application/json', **headers)
        self.assertEqual(response.status_code, 200)
        profile.refresh_from_db()
        settings.refresh_from_db()
        self.assertEqual(profile.status, 'published')
        self.assertTrue(profile.approved)
        self.assertIsNotNone(profile.publish_at)
        self.assertEqual(settings.status, 'published')
        self.assertTrue(settings.approved)
        self.assertIsNotNone(settings.publish_at)
        data = response.json()
        self.assertEqual(data['profile']['id'], profile.pk)
        self.assertTrue(data['settings']['exists'])

    def test_publish_together_rejects_stale_revision(self):
        profile = self.profile('stale-together')
        settings = SiteSettings.objects.get(profile=profile)
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        response = self.client.post(f'/api/v1/admin/profiles/{profile.pk}/publish-together', {
            'expected_profile_revision': profile.revision + 1,
            'expected_settings_revision': settings.revision,
        }, content_type='application/json', **headers)
        self.assertEqual(response.status_code, 409)

    def test_profile_field_errors_are_safe_and_field_specific(self):
        profile = self.profile('field-errors')
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        other = self.profile('taken-slug')
        secret = 'TOPSECRET_VALUE'
        # Duplicate slug
        response = self.client.patch(f'/api/v1/admin/profiles/{profile.pk}', {
            'expected_revision': profile.revision, 'slug': other.slug,
        }, content_type='application/json', **headers)
        self.assertEqual(response.status_code, 400)
        data = response.json()
        self.assertEqual(data['code'], 'validation_error')
        self.assertEqual(data['fields']['slug'], ['This slug is already in use.'])
        body = response.content.decode()
        self.assertNotIn('traceback', body.lower())
        # Over-length fields - must not echo submitted secret values
        profile.refresh_from_db()
        response = self.client.patch(f'/api/v1/admin/profiles/{profile.pk}', {
            'expected_revision': profile.revision, 'display_name': 'x' * 151,
            'headline': secret,
        }, content_type='application/json', **headers)
        self.assertEqual(response.status_code, 400)
        data = response.json()
        self.assertEqual(data['code'], 'validation_error')
        self.assertIn('display_name', data['fields'])
        body = response.content.decode()
        self.assertNotIn(secret, body)
        self.assertNotIn('TOPSECRET', body)
        self.assertNotIn('traceback', body.lower())

    def test_site_settings_field_errors_are_safe(self):
        profile = self.profile('settings-errors')
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        settings_obj = SiteSettings.objects.get(profile=profile)
        response = self.client.post(f'/api/v1/admin/profiles/{profile.pk}/settings', {
            'expected_revision': settings_obj.revision, 'status': 'bogus', 'approved': True,
            'publish_at': 'not-a-date', 'show_social_links': True, 'show_resume': False,
        }, content_type='application/json', **headers)
        self.assertEqual(response.status_code, 400)
        data = response.json()
        self.assertEqual(data['code'], 'validation_error')
        self.assertIn('status', data['fields'])
        body = response.content.decode().lower()
        self.assertNotIn('traceback', body)
        self.assertNotIn('settings_mod', body)

    def test_public_child_managers_hide_unpublished_parent(self):
        profile = self.profile('private-parent')
        config = SiteSettings.objects.get(profile=profile)
        config.owner = self.owner; config.status = 'published'; config.approved = True
        config.publish_at = self.now; config.show_social_links = True; config.save()
        SocialLink.objects.create(owner=self.owner, profile=profile, slug='link', label='Link',
                                  url='https://example.com', status='published', approved=True, publish_at=self.now)
        self.assertFalse(SiteSettings.public.exists())
        self.assertFalse(SocialLink.public.exists())

    @override_settings(CLOUDINARY_CLOUD_NAME='test-cloud')
    def test_public_identity_requires_published_settings_and_filters_media(self):
        profile = self.public_profile('identity')
        path = '/api/v1/public/site-settings/identity'
        config = SiteSettings.objects.get(profile=profile)
        config.owner = self.owner; config.save(update_fields=['owner'])
        self.assertEqual(self.client.get(path).status_code, 404)

        config.status, config.approved, config.publish_at = 'published', True, self.now
        config.save()

        def asset(suffix, visibility, status):
            return MediaAsset.objects.create(
                owner=self.owner, public_id='personal-brand/media/' + suffix * 32, resource_type='image',
                width=10, height=10, format='png', size=100, alt='Image description',
                visibility=visibility, checksum=suffix * 64, upload_status=status,
            )
        public = asset('a', 'public', 'ready')
        private = asset('b', 'private', 'ready')
        failed = asset('c', 'public', 'failed')
        for item in (public, private, failed):
            MediaUsage.objects.create(asset=item, content_type='core.siteprofile', object_id=profile.pk, role='portrait')
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['display_name'], 'identity')
        self.assertEqual(len(data['media']), 1)
        self.assertIn('/test-cloud/image/upload/', data['media'][0]['url'])
        self.assertNotIn('checksum', str(data))
        self.assertNotIn('owner', data)
        self.assertIn('no-store', response['Cache-Control'])
        profile.status = 'draft'
        profile.save()
        self.assertEqual(self.client.get(path).status_code, 404)

    def test_public_shell_only_exposes_published_navigation_and_safe_socials(self):
        profile = self.public_profile('shell')
        profile.bio = 'An approved biography.'
        profile.save()
        config = SiteSettings.objects.get(profile=profile)
        config.owner = self.owner; config.status = 'published'; config.approved = True
        config.publish_at = self.now; config.show_social_links = True; config.save()
        SocialLink.objects.create(owner=self.owner, profile=profile, slug='visible-social', label='Visible',
                                  url='https://example.com', status='published', approved=True, publish_at=self.now)
        SocialLink.objects.create(owner=self.owner, profile=profile, slug='draft-social', label='Draft',
                                  url='https://example.com')
        SocialLink.objects.create(owner=self.owner, profile=profile, slug='bad-social', label='Unsafe',
                                  url='javascript:alert(1)', status='published', approved=True, publish_at=self.now)
        data = self.client.get('/api/v1/public/site-settings/shell').json()
        self.assertEqual(data['navigation'], ['about', 'contact'])
        self.assertEqual([item['label'] for item in data['social_links']], ['Visible'])
        self.assertNotIn('owner', str(data))
        config.show_social_links = False
        config.save()
        self.assertEqual(self.client.get('/api/v1/public/site-settings/shell').json()['social_links'], [])
        profile.bio = ''
        profile.save()
        self.assertEqual(self.client.get('/api/v1/public/site-settings/shell').json()['navigation'], ['contact'])

    def test_admin_preview_and_edit_require_verified_superuser(self):
        profile = self.profile('private', bio='Private text')
        path = f'/api/v1/admin/profiles/{profile.pk}'
        self.assertNotEqual(self.client.get(path).status_code, 200)
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        response = self.client.get(path, **headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['bio'], 'Private text')
        self.assertIn('no-store', response['Cache-Control'])
        response = self.client.patch(path, {'expected_revision': 1, 'headline': 'updated'},
                                     content_type='application/json', **headers)
        self.assertEqual(response.status_code, 200)
        response = self.client.patch(path, {'expected_revision': 1, 'headline': 'stale'},
                                     content_type='application/json', **headers)
        self.assertEqual(response.status_code, 409)

    def test_publishing_readiness_requires_verified_superuser_and_reports_failures(self):
        profile = self.profile('readiness-draft')
        path = f'/api/v1/admin/profiles/{profile.pk}/readiness'
        self.assertNotEqual(self.client.get(path).status_code, 200)
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        with patch.dict('os.environ', {}, clear=False):
            import os
            os.environ.pop('SITE_PROFILE_SLUG', None)
            response = self.client.get(path, **headers)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['profile_id'], profile.pk)
        self.assertIn('no-store', response['Cache-Control'])
        by_key = {item['key']: item for item in data['checks']}
        self.assertFalse(by_key['profile_published']['ok'])
        self.assertFalse(by_key['settings_published']['ok'])
        self.assertFalse(by_key['site_profile_slug']['ok'])
        self.assertEqual(by_key['site_profile_slug']['matches_site_profile_slug'], False)
        self.assertEqual(by_key['public_identity']['public_identity_count'], 0)
        self.assertFalse(by_key['portrait_ready']['ok'])
        self.assertEqual(by_key['public_social_links']['social_links_total'], 0)
        self.assertEqual(by_key['public_social_links']['social_links_public'], 0)

    @patch.dict('os.environ', {'SITE_PROFILE_SLUG': 'ready-slug'})
    def test_publishing_readiness_reports_ready_state(self):
        profile = self.profile('ready-slug', status='published', approved=True, publish_at=self.now - timedelta(minutes=1))
        config = SiteSettings.objects.get(profile=profile)
        config.owner = self.owner; config.status = 'published'; config.approved = True
        config.publish_at = self.now - timedelta(minutes=1); config.show_social_links = True; config.save()
        SocialLink.objects.create(owner=self.owner, profile=profile, slug='public-link', label='Public',
                                  url='https://example.com', status='published', approved=True,
                                  publish_at=self.now - timedelta(minutes=1))
        IdentitySection.objects.create(owner=self.owner, profile=profile, kind='chapter', slug='intro', title='Intro',
                                       body='Body', position=0, is_private=False, status='published', approved=True,
                                       publish_at=self.now - timedelta(minutes=1))
        portrait = MediaAsset.objects.create(owner=self.owner, public_id='ready/portrait', resource_type='image', width=100, height=100,
                                             format='jpg', size=1000, alt='Portrait', visibility='public', checksum='p-ready', upload_status='ready')
        MediaUsage.objects.create(asset=portrait, content_type='core.siteprofile', object_id=profile.pk, role='portrait')
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings_mod.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        response = self.client.get(f'/api/v1/admin/profiles/{profile.pk}/readiness', **headers)
        self.assertEqual(response.status_code, 200)
        by_key = {item['key']: item for item in response.json()['checks']}
        self.assertTrue(all(item['ok'] for item in by_key.values()))
        self.assertTrue(by_key['site_profile_slug']['matches_site_profile_slug'])
        self.assertEqual(by_key['public_identity']['public_identity_count'], 1)
        self.assertEqual(by_key['public_social_links']['social_links_total'], 1)
        self.assertEqual(by_key['public_social_links']['social_links_public'], 1)


class ConcurrentPublicationTests(TransactionTestCase):
    def test_competing_revisions_do_not_overwrite_each_other(self):
        owner = get_user_model().objects.create_superuser(username='concurrent', password='test-password')
        profile = create_profile(actor=owner, slug='race', display_name='Original')
        barrier = Barrier(2)

        def edit(value):
            barrier.wait(timeout=5)
            try:
                update_profile(profile_id=profile.pk, expected_revision=1, actor=owner, changes={'headline': value})
                return 'updated'
            except (RevisionConflict, DatabaseError):
                return 'conflict'
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(edit, ('first', 'second')))
        profile.refresh_from_db()
        self.assertLessEqual(results.count('updated'), 1)
        self.assertGreaterEqual(results.count('conflict'), 1)
        if results.count('updated') == 0:
            self.assertEqual(profile.revision, 1)
            update_profile(profile_id=profile.pk, expected_revision=1, actor=owner, changes={'headline': 'first'})
            profile.refresh_from_db()
        self.assertEqual(profile.revision, 2)
        self.assertIn(profile.headline, ('first', 'second'))
