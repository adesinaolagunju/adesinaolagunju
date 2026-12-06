"""Phase 6a: field-level validation envelope, the Needs attention endpoint, the pillar kind, single profile."""
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.models import (AdminSession, Article, Category, ContactMessage, Credential, IdentitySection, MediaAsset,
                         MediaUsage, Project, Service, SiteProfile)
from tests.helpers import publish_site_settings


def _admin(owner):
    session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
    return {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
            'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class ErrorEnvelopeTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='envelope-owner', password='fixture')
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='envelope', display_name='Fixture',
                                                  status='published', publish_at=timezone.now() - timedelta(days=1))
        self.headers = _admin(self.owner)
        self.client = APIClient()

    def test_drf_validation_has_the_nested_error_with_fields_and_keeps_top_level_keys(self):
        response = self.client.post('/api/v1/admin/editorial/services', {'profile': self.profile.pk, 'slug': 'x'},
                                    format='json', **self.headers)
        self.assertEqual(response.status_code, 400)
        body = response.json()
        self.assertEqual(body['error']['code'], 'validation')
        self.assertEqual(body['error']['message'], 'Please correct the highlighted fields.')
        self.assertIn('name', body['error']['fields'])
        self.assertEqual(body['code'], 'validation_error')
        self.assertEqual(body['fields'], body['error']['fields'])

    def test_model_validation_keeps_field_names(self):
        response = self.client.post('/api/v1/admin/editorial/services', {
            'profile': self.profile.pk, 'name': 'Fixture', 'slug': 'unsafe', 'public_url': 'javascript:alert(1)',
            'status': 'draft', 'publish_at': None}, format='json', **self.headers)
        self.assertEqual(response.status_code, 400)
        self.assertIn('public_url', response.json()['error']['fields'])
        self.assertNotIn('javascript', str(response.json()))

    def test_messages_never_echo_submitted_values(self):
        response = self.client.post('/api/v1/admin/editorial/services', {
            'profile': self.profile.pk, 'name': 'Fixture', 'slug': 'Secret Value 42', 'status': 'draft'},
            format='json', **self.headers)
        self.assertEqual(response.status_code, 400)
        self.assertNotIn('Secret Value 42', str(response.json()))


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class AttentionTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='attention-owner', password='fixture')
        self.now = timezone.now()
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='attention', display_name='Fixture',
                                                  status='published', publish_at=self.now - timedelta(days=1))
        self.category = Category.objects.create(owner=self.owner, profile=self.profile, name='Essays', slug='essays',
                                                status='published', publish_at=self.now - timedelta(days=1))
        self.headers = _admin(self.owner)
        self.client = APIClient()

    def article(self, slug, **fields):
        values = {'owner': self.owner, 'profile': self.profile, 'category': self.category, 'author': self.owner,
                  'title': slug.title(), 'slug': slug, 'excerpt': 'Excerpt.', 'meta_description': 'Meta.',
                  'status': 'published', 'publish_at': self.now - timedelta(days=1)}
        values.update(fields)
        return Article.objects.create(**values)

    def attention(self):
        response = self.client.get('/api/v1/admin/attention', **self.headers)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def reasons(self):
        return {item['reason_code'] for item in self.attention()['items']}

    def test_permission_is_required(self):
        self.assertEqual(self.client.get('/api/v1/admin/attention').status_code, 403)

    def test_site_offline_when_the_profile_is_not_live(self):
        self.profile.status = 'draft'
        self.profile.save()
        self.assertIn('site_offline', self.reasons())
        self.profile.status = 'published'
        self.profile.save()
        self.assertNotIn('site_offline', self.reasons())

    def test_scheduled_items_say_when_they_go_live(self):
        self.article('later', publish_at=self.now + timedelta(days=3))
        items = [item for item in self.attention()['items'] if item['reason_code'] == 'scheduled']
        self.assertEqual(len(items), 1)
        self.assertIn('Goes live on', items[0]['reason_text'])
        self.assertTrue(items[0]['fix_url'].startswith('/admin/insights/'))

    def test_article_gaps_are_listed_and_clear_when_fixed(self):
        cover = MediaAsset.objects.create(owner=self.owner, public_id='fixture-cover', width=1, height=1, format='jpg',
                                          size=1, alt='Cover', checksum='c', visibility='public', upload_status='ready')
        gap = self.article('gap', excerpt='', meta_description='', cover=None)
        self.assertTrue({'missing_excerpt', 'missing_meta_description', 'missing_cover'} <= self.reasons())
        gap.excerpt = 'Now present.'; gap.meta_description = 'Now present.'; gap.cover = cover; gap.save()
        self.assertFalse({'missing_excerpt', 'missing_meta_description', 'missing_cover'} & self.reasons())

    def test_the_article_with_no_cover_appears_then_disappears_after_adding_one(self):
        article = self.article('no-cover')
        cover = MediaAsset.objects.create(owner=self.owner, public_id='fixture-cover-2', width=1, height=1, format='jpg',
                                          size=1, alt='Cover', checksum='c2', visibility='public', upload_status='ready')
        covered = [item for item in self.attention()['items'] if item['reason_code'] == 'missing_cover' and item['id'] == article.pk]
        self.assertEqual(len(covered), 1)
        article.cover = cover
        article.save()
        self.assertFalse([item for item in self.attention()['items'] if item['reason_code'] == 'missing_cover' and item['id'] == article.pk])

    def test_private_media_in_a_published_item(self):
        asset = MediaAsset.objects.create(owner=self.owner, public_id='private-one', width=1, height=1, format='jpg',
                                          size=1, alt='Private', checksum='p', visibility='private', upload_status='ready')
        article = self.article('private-media', cover=asset)
        MediaUsage.objects.create(asset=asset, content_type='core.article', object_id=article.pk, role='cover')
        items = [item for item in self.attention()['items'] if item['reason_code'] == 'private_media_in_use']
        self.assertEqual([item['id'] for item in items], [article.pk])

    def test_projects_without_a_cover_are_listed(self):
        Project.objects.create(owner=self.owner, profile=self.profile, slug='case', title='Case', category='Work',
                               role='Dev', status='published', publish_at=self.now - timedelta(days=1))
        self.assertIn('missing_cover', self.reasons())

    def test_unverified_credential_with_a_link_is_listed(self):
        Credential.objects.create(owner=self.owner, profile=self.profile, slug='cert', title='Cert', issued_precision='',
                                  verified_url='https://example.com/proof', verification_status='unverified',
                                  status='published', publish_at=self.now - timedelta(days=1))
        self.assertIn('hidden_credential_link', self.reasons())

    def test_failed_contact_notifications_do_not_show_the_sender(self):
        ContactMessage.objects.create(name='Private Sender', email='private@example.test', subject='Private subject',
                                      message='Private body text here.', consent=True, delivery_state='failed')
        response = self.attention()
        items = [item for item in response['items'] if item['reason_code'] == 'contact_delivery_failed']
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['fix_url'], '/admin/inbox')
        text = str(response)
        for private in ('Private Sender', 'private@example.test', 'Private subject', 'Private body'):
            self.assertNotIn(private, text)

    def test_counts_are_returned_for_every_reason_in_the_summary(self):
        counts = self.attention()['counts']
        for reason in ('site_offline', 'scheduled', 'private_media_in_use', 'missing_excerpt', 'missing_meta_description',
                       'missing_cover', 'hidden_credential_link', 'contact_delivery_failed'):
            self.assertIn(reason, counts)

    def test_query_count_does_not_grow_with_the_number_of_items(self):
        def count_queries():
            with CaptureQueriesContext(connection) as context:
                self.client.get('/api/v1/admin/attention', **self.headers)
            return len(context.captured_queries)
        baseline = count_queries()
        for index in range(25):
            self.article(f'bulk-{index}', excerpt='', meta_description='')
        self.assertEqual(count_queries(), baseline)
        self.assertLessEqual(baseline, 30)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PillarAndSingleProfileTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='pillar-owner', password='fixture')
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='pillars', display_name='Fixture',
                                                  status='published', publish_at=timezone.now() - timedelta(days=1))
        publish_site_settings(profile=self.profile, status='published', publish_at=timezone.now() - timedelta(days=1))

    def test_pillar_kind_is_public_and_carries_a_description(self):
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='pillar', slug='craft', title='Craft',
                                       body='Short description.', is_private=False, status='published',
                                       publish_at=timezone.now() - timedelta(days=1))
        payload = APIClient().get('/api/v1/public/identity/pillars').json()
        pillars = [section for section in payload['sections'] if section['kind'] == 'pillar']
        self.assertEqual(pillars[0]['title'], 'Craft')
        self.assertEqual(pillars[0]['body'], 'Short description.')

    def test_only_one_profile_can_be_created(self):
        headers = _admin(self.owner)
        response = APIClient().post('/api/v1/admin/profiles', {'display_name': 'Second', 'slug': 'second'},
                                    format='json', **headers)
        self.assertIn(response.status_code, (409, 400))
        self.assertEqual(SiteProfile.objects.count(), 1)
