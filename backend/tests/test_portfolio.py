import json
from datetime import timedelta

from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, ContentAudit, MediaAsset, SiteSettings, SkillGroup


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud', CLOUDINARY_API_KEY='test-key',
                   CLOUDINARY_API_SECRET='test-secret')
class PortfolioTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='profile', display_name='Profile',
                                      status='published', publish_at=self.now - timedelta(days=1))
        self.site_settings = publish_site_settings(
            owner=self.owner, profile=self.profile, status='published',
            publish_at=self.now - timedelta(days=1),
        )
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.admin_path = '/api/v1/admin/portfolio'
        self.public_path = '/api/v1/public/portfolio'
        self.published = {'status': 'published',
                          'publish_at': (self.now - timedelta(hours=1)).isoformat()}

    def asset(self, letter, visibility='public'):
        return MediaAsset.objects.create(
            owner=self.owner, public_id='personal-brand/media/' + letter * 32, resource_type='image',
            width=1200, height=800, format='png', size=100, alt='Isolated fixture image',
            caption='Isolated fixture caption', credit='Isolated fixture source', visibility=visibility,
            checksum=letter * 64, upload_status='ready',
        )

    def technology(self, name, slug, *, published=True):
        # Technologies are skills (one list for the site).
        if not hasattr(self, 'skill_group'):
            self.skill_group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Stack', slug='stack',
                                                         status='published', publish_at=self.now - timedelta(days=1))
        data = {'profile': self.profile.pk, 'group': self.skill_group.pk, 'name': name, 'slug': slug, 'position': 0,
                **(self.published if published else {'status': 'draft'})}
        response = self.client.post('/api/v1/admin/career/skills', data,
                                    content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def category(self, name):
        # Categories are skill groups.
        group, _ = SkillGroup.objects.get_or_create(profile=self.profile, slug=name.lower(), defaults={
            'owner': self.owner, 'name': name, 'status': 'published', 'publish_at': self.now - timedelta(days=1)})
        return group.pk

    def project(self, slug, *, title=None, category='Platform', featured=False, featured_order=0,
                published=True, **extra):
        data = {
            'profile': self.profile.pk, 'title': title or slug.replace('-', ' ').title(), 'slug': slug,
            'categories': [self.category(category)], 'summary': f'Illustrative summary for {slug}.', 'role': 'Engineer',
            'problem': 'Illustrative problem.', 'solution': 'Illustrative solution.',
            'architecture': 'Illustrative architecture.', 'outcomes': 'Illustrative outcomes.',
            'lessons': 'Illustrative lessons.', 'start_precision': 'year', 'start_year': 2024,
            'featured': featured, 'featured_order': featured_order, 'technologies': [],
            'sections': [], 'metrics': [], 'links': [], 'project_media': [],
        }
        if published:
            data.update(self.published)
        data.update(extra)
        response = self.client.post(f'{self.admin_path}/projects', data,
                                    content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def test_five_projects_filters_related_and_featured_order(self):
        django = self.technology('Django', 'django')
        nextjs = self.technology('Next.js', 'nextjs')
        self.project('flagship', title='Flagship system', featured=True, featured_order=1,
                     technologies=[django['id']])
        self.project('auth-service', category='Security', technologies=[django['id']])
        self.project('dashboard', category='Data', technologies=[nextjs['id']])
        self.project('migration', category='Platform', technologies=[nextjs['id']])
        self.project('internal-tool', category='Platform', technologies=[django['id']], is_confidential=True,
                     private_note='INTERNAL ONLY')

        listing = self.client.get(self.public_path)
        self.assertEqual(listing.status_code, 200)
        data = listing.json()
        self.assertEqual(len(data['projects']), 4)
        self.assertEqual(data['projects'][0]['slug'], 'flagship')
        self.assertEqual(data['categories'], ['Data', 'Platform', 'Security'])
        self.assertEqual([item['slug'] for item in data['technologies']], ['django', 'nextjs'])
        self.assertNotIn('INTERNAL ONLY', json.dumps(data))

        category = self.client.get(self.public_path, {'category': 'Security'}).json()
        self.assertEqual([item['slug'] for item in category['projects']], ['auth-service'])
        self.assertEqual(category['active_category'], 'Security')
        technology = self.client.get(self.public_path, {'technology': 'nextjs'}).json()
        self.assertEqual([item['slug'] for item in technology['projects']], ['dashboard', 'migration'])
        self.assertEqual(technology['active_technology'], 'nextjs')

        detail = self.client.get(f'{self.public_path}/flagship').json()
        self.assertEqual(len(detail['related_projects']), 3)
        self.assertNotIn('flagship', [item['slug'] for item in detail['related_projects']])
        self.assertIn('navigation', data)
        self.assertIn('work', data['navigation'])
        site = self.client.get('/api/v1/public/site-settings/profile').json()
        self.assertIn('work', site['navigation'])

    def test_a_case_study_can_have_several_categories(self):
        response = self.client.post(f'{self.admin_path}/projects', {
            'profile': self.profile.pk, 'title': 'Shop', 'slug': 'shop', 'categories': [self.category('Web'), self.category('Mobile')],
            'role': 'Engineer', **self.published}, content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        listing = self.client.get(self.public_path).json()
        shop = next(item for item in listing['projects'] if item['slug'] == 'shop')
        self.assertEqual(sorted(shop['categories']), ['Mobile', 'Web'])
        self.assertEqual(sorted(listing['categories']), ['Mobile', 'Web'])
        for name in ('Web', 'Mobile'):
            self.assertEqual([item['slug'] for item in self.client.get(self.public_path, {'category': name}).json()['projects']], ['shop'])
        empty = self.client.post(f'{self.admin_path}/projects', {
            'profile': self.profile.pk, 'title': 'None', 'slug': 'none', 'categories': [], 'role': 'Engineer'},
            content_type='application/json', **self.headers)
        self.assertEqual(empty.status_code, 400)
        self.assertIn('categories', empty.json()['fields'])

    def test_approved_claims_public_links_and_missing_media(self):
        item = self.project('no-media', metrics=[
            {'label': 'Latency', 'value': '120 ms', 'evidence_note': 'Isolated fixture measurement.',
             'claim_approved': True, 'position': 0},
            {'label': 'Draft claim', 'value': '999 ms', 'evidence_note': '', 'claim_approved': False,
             'position': 1},
        ], links=[
            {'label': 'Public repository', 'url': 'https://example.com/repository', 'kind': 'repository',
             'is_public': True, 'position': 0},
            {'label': 'Private repository', 'url': 'https://example.com/private', 'kind': 'repository',
             'is_public': False, 'position': 1},
        ])
        self.assertEqual(len(item['metrics']), 2)
        detail = self.client.get(f'{self.public_path}/no-media').json()
        self.assertEqual(detail['metrics'], [
            {'label': 'Latency', 'value': '120 ms', 'evidence_note': 'Isolated fixture measurement.'}])
        self.assertEqual([link['label'] for link in detail['links']], ['Public repository'])
        self.assertIsNone(detail['cover'])
        self.assertEqual(detail['media'], [])
        self.assertEqual(detail['sections'], [])
        self.assertNotIn('Private repository', json.dumps(detail))
        self.assertNotIn('Draft claim', json.dumps(detail))

    def test_invalid_url_draft_access_and_private_media(self):
        self.project('draft-project', published=False, is_confidential=True, private_note='SECRET NOTE')
        self.assertEqual(self.client.get(f'{self.public_path}/draft-project').status_code, 404)
        draft_listing = json.dumps(self.client.get(self.public_path).json())
        self.assertNotIn('draft-project', draft_listing)
        self.assertNotIn('SECRET NOTE', draft_listing)

        invalid = self.client.post(f'{self.admin_path}/projects', {
            'profile': self.profile.pk, 'title': 'Invalid link', 'slug': 'invalid-link',
            'categories': [self.category('Platform')], 'role': 'Engineer', 'links': [
                {'label': 'Unsafe', 'url': 'javascript:alert(1)', 'is_public': True, 'position': 0},
            ], **self.published,
        }, content_type='application/json', **self.headers)
        self.assertEqual(invalid.status_code, 400, invalid.content)

        private_asset = self.asset('b', visibility='private')
        private_media = self.client.post(f'{self.admin_path}/projects', {
            'profile': self.profile.pk, 'title': 'Private media', 'slug': 'private-media',
            'categories': [self.category('Platform')], 'role': 'Engineer',
            'project_media': [{'asset': private_asset.pk, 'role': 'gallery', 'position': 0}],
            **self.published,
        }, content_type='application/json', **self.headers)
        self.assertEqual(private_media.status_code, 400, private_media.content)

    def test_admin_preview_revision_conflict_and_archive(self):
        asset = self.asset('c')
        item = self.project('preview-project', cover_asset_id=asset.pk, sections=[
            {'kind': 'architecture', 'slug': 'architecture', 'title': 'Architecture',
             'body': 'Preview architecture.', 'position': 0, **self.published},
        ])
        preview = self.client.get(f'{self.admin_path}/projects/{item["id"]}/preview', **self.headers)
        self.assertEqual(preview.status_code, 200)
        preview_data = preview.json()
        self.assertEqual(preview_data['sections'][0]['title'], 'Architecture')
        self.assertEqual(preview_data['cover']['alt'], 'Isolated fixture image')

        stale = self.client.patch(f'{self.admin_path}/projects/{item["id"]}',
                                  {'expected_revision': 999, 'title': 'Stale'},
                                  content_type='application/json', **self.headers)
        self.assertEqual(stale.status_code, 409)

        updated = self.client.patch(f'{self.admin_path}/projects/{item["id"]}',
                                    {'expected_revision': item['revision'], 'title': 'Updated preview project'},
                                    content_type='application/json', **self.headers)
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(updated.json()['revision'], item['revision'] + 1)
        self.assertTrue(ContentAudit.objects.filter(entity_type='project', entity_id=item['id']).exists())

        archived = self.client.delete(f'{self.admin_path}/projects/{item["id"]}',
                                      {'expected_revision': updated.json()['revision']},
                                      content_type='application/json', **self.headers)
        self.assertEqual(archived.status_code, 204)
        self.assertEqual(self.client.get(f'{self.public_path}/preview-project').status_code, 404)

    def test_section_reorder_changes_public_order(self):
        item = self.project('ordered', sections=[
            {'kind': 'problem', 'slug': 'first', 'title': 'First', 'body': 'First body.', 'position': 0,
             **self.published},
            {'kind': 'solution', 'slug': 'second', 'title': 'Second', 'body': 'Second body.', 'position': 1,
             **self.published},
        ])
        sections = item['sections']
        reordered = [
            {**sections[1], 'position': 0},
            {**sections[0], 'position': 1},
        ]
        response = self.client.patch(f'{self.admin_path}/projects/{item["id"]}',
                                     {'expected_revision': item['revision'], 'sections': reordered},
                                     content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 200, response.content)
        titles = [section['title'] for section in self.client.get(f'{self.public_path}/ordered').json()['sections']]
        self.assertEqual(titles, ['Second', 'First'])

    def test_admin_requires_internal_authentication(self):
        response = self.client.get(f'{self.admin_path}/projects', {'profile': self.profile.pk})
        self.assertEqual(response.status_code, 403)
        non_owner = get_user_model().objects.create_user(username='viewer', password='test-password')
        session = AdminSession.objects.create(user=non_owner, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.assertEqual(self.client.get(f'{self.admin_path}/projects', {'profile': self.profile.pk},
                                         **headers).status_code, 403)
