"""Phase 3 publishing rules: an item is public when it is published, due, and its profile is live.

Site settings are configuration and do not gate content. Consent no longer gates gallery entries.
"""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.content_services import create_profile
from core.models import GalleryEntry, IdentitySection, MediaAsset, SiteProfile
from tests.helpers import publish_site_settings


def public_asset(owner, **overrides):
    values = dict(owner=owner, public_id='personal-brand/media/' + 'b' * 32, width=10, height=10, format='jpg',
                  size=1, alt='Fixture image', checksum='c' * 64, visibility='public', upload_status='ready',
                  resource_type='image')
    values.update(overrides)
    return MediaAsset.objects.create(**values)


@override_settings(ALLOWED_HOSTS=['testserver'])
class PublishingRuleTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='rules-owner', password='fixture')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='rules', display_name='Rules fixture',
                                      status='published', publish_at=self.now - timedelta(days=1))
        # Site settings stay in draft: they must not hide content any more.
        publish_site_settings(profile=self.profile, owner=self.owner, status='draft')

    def section(self, slug, **values):
        return IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='chapter', slug=slug,
                                              title=slug.title(), is_private=False, **values)

    def public_slugs(self):
        response = self.client.get('/api/v1/public/identity/rules')
        self.assertEqual(response.status_code, 200)
        return [item['slug'] for item in response.json()['sections']]

    def test_published_without_publish_time_is_stamped_now_and_visible(self):
        item = self.section('undated', status='published')
        item.refresh_from_db()
        self.assertIsNotNone(item.publish_at)
        self.assertLessEqual(item.publish_at, timezone.now())
        self.assertIn('undated', self.public_slugs())

    def test_scheduled_item_is_hidden_until_its_time_then_visible(self):
        future = timezone.now() + timedelta(days=2)
        self.section('later', status='published', publish_at=future)
        self.assertNotIn('later', self.public_slugs())
        with patch('django.utils.timezone.now', return_value=future + timedelta(minutes=1)):
            self.assertIn('later', self.public_slugs())

    def test_draft_and_archived_items_are_hidden(self):
        self.section('draft-item', status='draft')
        self.section('archived-item', status='archived', publish_at=self.now - timedelta(days=1))
        slugs = self.public_slugs()
        self.assertNotIn('draft-item', slugs)
        self.assertNotIn('archived-item', slugs)

    def test_draft_profile_hides_all_its_content(self):
        self.section('live', status='published', publish_at=self.now - timedelta(days=1))
        self.assertIn('live', self.public_slugs())
        SiteProfile.objects.filter(pk=self.profile.pk).update(status='draft')
        self.assertEqual(self.client.get('/api/v1/public/identity/rules').status_code, 404)

    def test_draft_site_settings_do_not_hide_published_content(self):
        self.section('visible-despite-draft-settings', status='published', publish_at=self.now - timedelta(days=1))
        self.assertIn('visible-despite-draft-settings', self.public_slugs())

    def test_unpublishing_keeps_publish_time(self):
        item = self.section('toggled', status='published', publish_at=self.now - timedelta(days=3))
        item.status = 'draft'
        item.save()
        item.refresh_from_db()
        self.assertEqual(item.publish_at.date(), (self.now - timedelta(days=3)).date())

    def test_gallery_entry_publishes_without_consent(self):
        asset = public_asset(self.owner)
        entry = GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=asset, slug='no-consent-needed',
                                            title='Photo', alt='Photo alt', status='published')
        entry.refresh_from_db()
        self.assertIsNotNone(entry.publish_at)
        slugs = [item['slug'] for item in self.client.get('/api/v1/public/gallery').json()['entries']]
        self.assertIn('no-consent-needed', slugs)

    def test_private_asset_hides_gallery_entry(self):
        asset = public_asset(self.owner, visibility='private', public_id='personal-brand/media/' + 'd' * 32)
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=asset, slug='private-photo',
                                    title='Private photo', alt='Alt', status='published')
        slugs = [item['slug'] for item in self.client.get('/api/v1/public/gallery').json()['entries']]
        self.assertNotIn('private-photo', slugs)
