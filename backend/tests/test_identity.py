from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, IdentitySection, MediaAsset, MediaUsage, SiteSettings


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud')
class IdentityTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.user, slug='profile', display_name='Profile', bio='Published biography',
                                      status='published', publish_at=self.now - timedelta(days=1))
        config = SiteSettings.objects.get(profile=self.profile)
        config.owner = self.user; config.status = 'published'; config.publish_at = self.now
        config.save()
        session = AdminSession.objects.create(user=self.user, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.path = '/api/v1/admin/identity'

    def create(self, **data):
        values = {'profile': self.profile.pk, 'kind': 'chapter', 'slug': 'chapter', 'title': 'Chapter', **data}
        return self.client.post(self.path, values, content_type='application/json', **self.headers)

    def test_published_without_publish_time_is_stamped_now_and_visible(self):
        # Phase 3: publishing with no time sets publish_at to now, so it is never silently hidden.
        created = self.create(slug='undated', is_private=False, status='published')
        self.assertEqual(created.status_code, 201)
        self.assertIsNotNone(created.json()['publish_at'])
        sections = self.client.get('/api/v1/public/identity/profile').json()['sections']
        self.assertIn('undated', [section['slug'] for section in sections])
        draft = self.create(slug='draft-first', is_private=False).json()
        patched = self.client.patch(f"{self.path}/{draft['id']}",
                                    {'expected_revision': draft['revision'], 'status': 'published'},
                                    content_type='application/json', **self.headers)
        self.assertEqual(patched.status_code, 200)
        self.assertIsNotNone(patched.json()['publish_at'])
        self.assertIn('draft-first', [s['slug'] for s in self.client.get('/api/v1/public/identity/profile').json()['sections']])

    def test_private_default_and_public_approval(self):
        response = self.create(source_note='PRIVATE SOURCE', body='PRIVATE FAMILY DETAIL', status='published',
                               publish_at=self.now.isoformat())
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()['is_private'])
        public = self.client.get('/api/v1/public/identity/profile').json()
        self.assertEqual(public['sections'], [])
        item = response.json()
        changed = self.client.patch(f"{self.path}/{item['id']}", {'expected_revision': 1, 'is_private': False},
                                    content_type='application/json', **self.headers)
        self.assertEqual(changed.status_code, 200)
        public = self.client.get('/api/v1/public/identity/profile').json()
        self.assertEqual(public['sections'][0]['title'], 'Chapter')
        self.assertNotIn('PRIVATE SOURCE', str(public))
        self.assertNotIn('source_note', str(public))

    def test_partial_date_order_without_invented_components(self):
        for slug, precision, year, month, day in [
            ('day', 'day', 2001, 3, 9), ('year', 'year', 2001, None, None),
            ('month', 'month', 2001, 3, None), ('undated', '', None, None, None),
            ('earlier', 'year', 1999, None, None),
        ]:
            response = self.create(kind='milestone', slug=slug, title=slug, date_precision=precision,
                                   year=year, month=month, day=day, is_private=False,
                                   status='published', publish_at=self.now.isoformat())
            self.assertEqual(response.status_code, 201)
        sections = self.client.get('/api/v1/public/identity/profile').json()['sections']
        self.assertEqual([item['slug'] for item in sections], ['earlier', 'year', 'month', 'day', 'undated'])
        self.assertIsNone(sections[1]['month'])
        self.assertIsNone(sections[2]['day'])
        self.assertIsNone(sections[-1]['year'])
        invalid = self.create(kind='milestone', slug='invalid-date', date_precision='day',
                              year=2023, month=2, day=30)
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.json()['code'], 'validation_error')
        self.assertIn('day', invalid.json()['fields'])
        invented = self.create(kind='milestone', slug='invented', date_precision='year',
                               year=2020, month=1)
        self.assertEqual(invented.status_code, 400)
        self.assertIn('date_precision', invented.json()['fields'])

    def test_future_draft_archived_and_unpublished_parent_excluded(self):
        for slug, extra in [
            ('draft', {}), ('future', {'status': 'published', 'publish_at': (self.now + timedelta(days=1)).isoformat()}),
            ('archived', {'status': 'archived', 'publish_at': self.now.isoformat()}),
        ]:
            self.assertEqual(self.create(slug=slug, is_private=False, **extra).status_code, 201)
        self.assertEqual(self.client.get('/api/v1/public/identity/profile').json()['sections'], [])
        self.profile.status = 'draft'
        self.profile.save()
        self.assertEqual(self.client.get('/api/v1/public/identity/profile').status_code, 404)

    def test_admin_authorization_revisions_reorder_and_archive(self):
        self.assertNotEqual(self.client.get(self.path, {'profile': self.profile.pk}).status_code, 200)
        a = self.create(slug='a').json()
        b = self.create(slug='b').json()
        reorder = {'profile': self.profile.pk, 'chapters': [{'id': b['id'], 'revision': 1}, {'id': a['id'], 'revision': 1}]}
        self.assertEqual(self.client.post(f'{self.path}/reorder', reorder, content_type='application/json', **self.headers).status_code, 200)
        self.assertEqual(list(IdentitySection.objects.order_by('position', 'id').values_list('slug', flat=True)), ['b', 'a'])
        self.assertEqual(self.client.post(f'{self.path}/reorder', reorder, content_type='application/json', **self.headers).status_code, 409)
        a = IdentitySection.objects.get(pk=a['id'])
        self.assertEqual(self.client.delete(f'{self.path}/{a.pk}', {'expected_revision': a.revision},
                                            content_type='application/json', **self.headers).status_code, 204)
        a.refresh_from_db()
        self.assertEqual(a.status, 'archived')

    def test_field_errors_for_identity_slug_and_overlength(self):
        self.create(slug='dup-slug')
        dup = self.create(slug='dup-slug', title='Another')
        self.assertEqual(dup.status_code, 400)
        self.assertEqual(dup.json()['code'], 'validation_error')
        self.assertEqual(dup.json()['fields']['slug'], ['This slug is already in use.'])
        long_title = self.create(slug='long-title', title='x' * 201)
        self.assertEqual(long_title.status_code, 400)
        self.assertIn('title', long_title.json()['fields'])
        body = long_title.content.decode()
        self.assertNotIn('SECRET_VALUE', body)

    @override_settings(CLOUDINARY_CLOUD_NAME='test-cloud')
    def test_patch_rejects_kind_and_profile_but_saves_the_other_fields(self):
        item = self.create(slug='editable').json()
        rejected = self.client.patch(f"{self.path}/{item['id']}",
                                     {'expected_revision': item['revision'], 'kind': 'chapter', 'title': 'Nope'},
                                     content_type='application/json', **self.headers)
        self.assertEqual(rejected.status_code, 400)

        edited = self.client.patch(f"{self.path}/{item['id']}",
                                   {'expected_revision': item['revision'], 'title': 'Edited', 'body': 'Edited body',
                                    'slug': 'edited', 'is_private': False, 'status': 'draft'},
                                   content_type='application/json', **self.headers)
        self.assertEqual(edited.status_code, 200, edited.content)
        self.assertEqual(edited.json()['title'], 'Edited')

    def test_settings_and_portrait_updates_are_revisioned_and_public_only(self):
        settings_path = f'/api/v1/admin/profiles/{self.profile.pk}/settings'
        current = self.client.get(settings_path, **self.headers).json()
        changed = self.client.post(settings_path, {'expected_revision': current['revision'], 'status': 'published',
                                   'publish_at': self.now.isoformat(), 'show_social_links': False},
                                   content_type='application/json', **self.headers)
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(changed.json()['revision'], current['revision'] + 1)
        self.assertEqual(self.client.post(settings_path, {'expected_revision': current['revision'], 'status': 'draft',
                                                        'publish_at': None, 'show_social_links': False},
                                          content_type='application/json', **self.headers).status_code, 409)
        asset = MediaAsset.objects.create(owner=self.user, public_id='personal-brand/media/' + 'a' * 32,
                                          resource_type='image', width=5, height=5, format='png', size=42, alt='Portrait',
                                          visibility='public', checksum='a' * 64, upload_status='ready')
        portrait_path = f'/api/v1/admin/profiles/{self.profile.pk}/portrait'
        result = self.client.post(portrait_path, {'expected_revision': self.profile.revision, 'asset_id': asset.pk},
                                  content_type='application/json', **self.headers)
        self.assertEqual(result.status_code, 200)
        self.assertTrue(MediaUsage.objects.filter(asset=asset, role='portrait').exists())
        self.assertEqual(self.client.get('/api/v1/public/identity/profile').json()['portrait']['alt'], 'Portrait')
        self.assertEqual(self.client.post(portrait_path, {'expected_revision': self.profile.revision, 'asset_id': None},
                                          content_type='application/json', **self.headers).status_code, 409)
