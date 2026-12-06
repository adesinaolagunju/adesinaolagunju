import io
import json
import tempfile
from datetime import timedelta
from pathlib import Path

from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import (AdminSession, Credential, Education, Experience, MediaAsset, MediaUsage, SiteSettings,
                         Skill, SkillGroup)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud')
class CareerTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='profile', display_name='Profile',
                                      status='published', approved=True, publish_at=self.now - timedelta(days=1))
        self.site_settings = publish_site_settings(
            owner=self.owner, profile=self.profile, status='published', approved=True,
            publish_at=self.now - timedelta(days=1), show_resume=True,
        )
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.admin_path = '/api/v1/admin/career'
        self.public_path = '/api/v1/public/career/profile'
        self.published = {'status': 'published', 'approved': True, 'publish_at': self.now.isoformat()}

    def create(self, resource, **data):
        return self.client.post(f'{self.admin_path}/{resource}', {'profile': self.profile.pk, **data},
                                content_type='application/json', **self.headers)

    def patch(self, resource, pk, **data):
        if 'expected_revision' not in data:
            current_response = self.client.get(f'{self.admin_path}/{resource}/{pk}', **self.headers)
            assert current_response.status_code == 200, current_response.content
            current = current_response.json()
            data['expected_revision'] = current['revision']
        return self.client.patch(f'{self.admin_path}/{resource}/{pk}', data,
                                 content_type='application/json', **self.headers)

    def asset(self, letter, visibility='public', upload_status='ready'):
        return MediaAsset.objects.create(
            owner=self.owner, public_id='personal-brand/media/' + letter * 32, resource_type='image',
            width=10, height=10, format='png', size=100, alt='Certificate image', caption='Issued certificate',
            credit='Issuer', visibility=visibility, checksum=letter * 64, upload_status=upload_status,
        )

    def test_public_requires_published_profile_and_settings(self):
        self.assertEqual(self.client.get(self.public_path).status_code, 200)
        self.site_settings.show_resume = False
        self.site_settings.save(update_fields=['show_resume'])
        self.assertEqual(self.client.get('/api/v1/public/resume/profile').status_code, 404)
        self.assertEqual(self.client.get(self.public_path).status_code, 200)
        self.profile.status = 'draft'
        self.profile.save(update_fields=['status'])
        self.assertEqual(self.client.get(self.public_path).status_code, 404)

    def test_confidential_experience_redacts_identifying_details(self):
        response = self.create('experiences', slug='secret', role='Implementation lead',
                               organization_name='Ajobabalaje', location='Lagos',
                               summary='PRIVATE IMPLEMENTATION DETAIL', achievements=['PRIVATE ACHIEVEMENT'],
                               confidential_note='PRIVATE SOURCE NOTE', is_confidential=True,
                               verified_url='https://example.com/private', start_precision='year',
                               start_year=2020, is_current=True, **self.published)
        self.assertEqual(response.status_code, 201, response.content)
        data = self.client.get(self.public_path).json()
        rendered = json.dumps(data)
        self.assertEqual(len(data['experiences']), 1)
        item = data['experiences'][0]
        self.assertTrue(item['is_redacted'])
        self.assertEqual(item['role'], 'Confidential experience')
        self.assertIsNone(item['organization'])
        self.assertIsNone(item['location'])
        self.assertEqual(item['achievements'], [])
        self.assertEqual(item['summary'], '')
        self.assertIsNone(item['verified_url'])
        self.assertEqual(item['skills'], [])
        for secret in ('Ajobabalaje', 'PRIVATE IMPLEMENTATION DETAIL', 'PRIVATE ACHIEVEMENT', 'PRIVATE SOURCE NOTE'):
            self.assertNotIn(secret, rendered)
        self.assertTrue(item['is_current'])
        self.assertIsNone(item['end_year'])
        pdf = self.client.get('/api/v1/public/resume/profile/pdf')
        self.assertEqual(pdf.status_code, 200)
        self.assertNotIn(b'Ajobabalaje', pdf.content)
        self.assertIn(b'Present', pdf.content)

    def test_overlapping_dates_and_partial_precision_are_handled(self):
        first = self.create('experiences', slug='first', role='First', start_precision='year', start_year=2020,
                            end_precision='year', end_year=2022, **self.published)
        second = self.create('experiences', slug='second', role='Second', start_precision='month',
                             start_year=2021, start_month=6, end_precision='year', end_year=2023, **self.published)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        items = self.client.get(f'{self.admin_path}/experiences', {'profile': self.profile.pk}, **self.headers).json()['results']
        by_slug = {item['slug']: item for item in items}
        self.assertEqual(by_slug['first']['overlapping_ids'], [by_slug['second']['id']])
        self.assertEqual(by_slug['second']['overlapping_ids'], [by_slug['first']['id']])
        invalid = self.create('experiences', slug='invalid', role='Invalid', start_precision='day',
                              start_year=2024, start_month=2, start_day=30, **self.published)
        self.assertEqual(invalid.status_code, 400)
        backwards = self.create('experiences', slug='backwards', role='Backwards', start_precision='year',
                                start_year=2024, end_precision='year', end_year=2023, **self.published)
        self.assertEqual(backwards.status_code, 400)
        current_with_end = self.create('experiences', slug='current-end', role='Current', start_precision='year',
                                       start_year=2024, end_precision='year', end_year=2025, is_current=True,
                                       **self.published)
        self.assertEqual(current_with_end.status_code, 400)

    def test_grouped_skills_have_no_proficiency_claims(self):
        group = self.create('skill-groups', name='Engineering', slug='engineering', position=0, **self.published)
        self.assertEqual(group.status_code, 201, group.content)
        skill = self.create('skills', group=group.json()['id'], name='Django', slug='django', position=0,
                            is_featured=True, **self.published)
        self.assertEqual(skill.status_code, 201, skill.content)
        data = self.client.get(self.public_path).json()
        self.assertEqual(data['skill_groups'][0]['skills'][0]['name'], 'Django')
        self.assertNotIn('proficiency', json.dumps(data).lower())
        self.assertNotIn('percent', json.dumps(data).lower())

    def test_certificate_images_require_public_ready_assets(self):
        credential = self.create('credentials', title='Certificate', slug='certificate', issuer_name='Example issuer',
                                 issued_precision='year', issued_year=2024, verification_status='verified',
                                 verified_url='https://example.com/verify', **self.published)
        self.assertEqual(credential.status_code, 201, credential.content)
        item = credential.json()
        private = self.asset('b', visibility='private')
        blocked = self.patch('credentials', item['id'], media_asset_id=private.pk)
        self.assertEqual(blocked.status_code, 400)
        public = self.asset('a', visibility='public')
        attached = self.patch('credentials', item['id'], media_asset_id=public.pk)
        self.assertEqual(attached.status_code, 200, attached.content)
        data = self.client.get(self.public_path).json()
        media = data['credentials'][0]['media']
        self.assertTrue(media['url'].startswith('https://res.cloudinary.com/test-cloud/image/upload/'))
        self.assertEqual(media['alt'], 'Certificate image')
        self.assertEqual(media['credit'], 'Issuer')
        failed = self.asset('c', visibility='public', upload_status='failed')
        MediaUsage.objects.filter(content_type='core.credential', object_id=item['id'], role='certificate').delete()
        MediaUsage.objects.create(asset=failed, content_type='core.credential', object_id=item['id'], role='certificate')
        self.assertIsNone(self.client.get(self.public_path).json()['credentials'][0]['media'])

    def test_credentials_hide_unverified_urls_and_unpublished_content(self):
        visible = self.create('credentials', title='Visible', slug='visible', issuer_name='Issuer',
                              issued_precision='year', issued_year=2023, verification_status='unverified',
                              verified_url='https://example.com/unverified', **self.published)
        self.assertEqual(visible.status_code, 201)
        self.create('credentials', title='Draft', slug='draft', issuer_name='Issuer',
                    issued_precision='year', issued_year=2023)
        self.create('education', slug='draft-school', degree='Degree', start_precision='year', start_year=2020)
        data = self.client.get(self.public_path).json()
        self.assertEqual([item['slug'] for item in data['credentials']], ['visible'])
        self.assertIsNone(data['credentials'][0]['verified_url'])
        self.assertEqual(data['education'], [])

    def test_revision_conflicts_soft_archive_and_authorization(self):
        created = self.create('education', slug='school', degree='Degree', start_precision='year', start_year=2020,
                              **self.published)
        self.assertEqual(created.status_code, 201)
        item = created.json()
        stale = self.patch('education', item['id'], expected_revision=99, field='ignored')
        self.assertEqual(stale.status_code, 409)
        changed = self.patch('education', item['id'], expected_revision=1, field_of_study='Study')
        self.assertEqual(changed.status_code, 200, changed.content)
        archived = self.client.delete(f'{self.admin_path}/education/{item["id"]}',
                                      {'expected_revision': changed.json()['revision']},
                                      content_type='application/json', **self.headers)
        self.assertEqual(archived.status_code, 204)
        self.assertEqual(Education.objects.get(pk=item['id']).status, 'archived')
        self.assertNotEqual(self.client.get(f'{self.admin_path}/education', {'profile': self.profile.pk}).status_code, 200)
        self.owner.is_superuser = False
        self.owner.save(update_fields=['is_superuser'])
        self.assertNotEqual(self.client.get(f'{self.admin_path}/education', {'profile': self.profile.pk}, **self.headers).status_code, 200)

    def test_nineteen_credential_import_ready_but_never_auto_published(self):
        entries = [{
            'title': f'Course {index:02d}', 'slug': f'course-{index:02d}', 'issuer_name': 'Example issuer',
            'issued': {'precision': 'year', 'year': 2020 + index % 5}, 'evidence': [f'Evidence {index}'],
        } for index in range(19)]
        with tempfile.TemporaryDirectory(dir='/tmp/opencode') as directory:
            path = Path(directory) / 'credentials.json'
            path.write_text(json.dumps(entries), encoding='utf-8')
            dry = io.StringIO()
            call_command('import_credentials', '--file', str(path), '--profile', str(self.profile.pk),
                         '--owner', 'owner', '--dry-run', stdout=dry)
            self.assertIn('Dry run: 19 credentials', dry.getvalue())
            self.assertEqual(Credential.objects.count(), 0)
            result = io.StringIO()
            call_command('import_credentials', '--file', str(path), '--profile', str(self.profile.pk),
                         '--owner', 'owner', '--force', stdout=result)
            self.assertIn('Imported: 19 credentials', result.getvalue())
            repeat = io.StringIO()
            call_command('import_credentials', '--file', str(path), '--profile', str(self.profile.pk),
                         '--owner', 'owner', '--force', stdout=repeat)
            self.assertIn('skipped 19 duplicates', repeat.getvalue())
        self.assertEqual(Credential.objects.count(), 19)
        self.assertFalse(Credential.objects.filter(approved=True).exists())
        self.assertFalse(Credential.objects.filter(publish_at__isnull=False).exists())
