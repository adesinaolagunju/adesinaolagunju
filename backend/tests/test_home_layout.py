"""Phase R5: the home page builder."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import SimpleTestCase, TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from core import home_layout as rules
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import (AdminSession, Article, Category, ContentAudit, Credential, HomeLayout, MediaAsset, MediaUsage,
                         Service, SiteSettings, Skill, SkillGroup)
from tests.helpers import publish_site_settings

LAUNCH_KINDS = ['highlights', 'pillars', 'featured_work', 'journey', 'insights', 'initiatives', 'closing']


class LayoutRulesTests(SimpleTestCase):
    def test_default_is_the_launch_page_with_new_blocks_off(self):
        layout = rules.public_layout([])
        self.assertEqual([entry['kind'] for entry in layout], LAUNCH_KINDS)
        titles = {entry['kind']: entry['title'] for entry in layout}
        self.assertEqual(titles['featured_work'], 'Selected work')
        self.assertEqual(titles['insights'], 'Latest insights')
        self.assertEqual({entry['kind']: entry.get('limit') for entry in layout if 'limit' in entry},
                         {'featured_work': 3, 'journey': 3, 'insights': 3, 'initiatives': 3})
        self.assertEqual(rules.errors(rules.default_sections()), [])
        for key in rules.PRESETS:
            self.assertEqual(rules.errors(rules.preset_sections(key)), [], key)

    def test_order_titles_and_missing_blocks(self):
        layout = rules.public_layout([
            {'kind': 'services', 'enabled': True, 'title': 'Work with me', 'intro': 'Hello', 'limit': 2},
            {'kind': 'featured_work', 'enabled': True, 'title': '', 'intro': '', 'limit': 4, 'source': 'latest'},
            {'kind': 'closing', 'enabled': True, 'title': '', 'intro': ''},
        ])
        self.assertEqual([entry['kind'] for entry in layout], ['services', 'featured_work', 'closing'])
        self.assertEqual(layout[0], {'kind': 'services', 'title': 'Work with me', 'intro': 'Hello', 'limit': 2})
        self.assertEqual(layout[1]['source'], 'latest')
        completed = rules.complete([{'kind': 'closing', 'enabled': True, 'title': '', 'intro': ''}])
        self.assertEqual(completed[-1]['kind'], 'closing')  # unmentioned blocks are added, off, before closing
        self.assertTrue(all(not item['enabled'] for item in completed[:-1]))

    def test_validation(self):
        base = rules.default_sections()
        cases = [
            'nope', [{'kind': 'blog', 'enabled': True, 'title': '', 'intro': ''}],
            [*base, base[0]],
            [{**base[2], 'limit': 99}], [{**base[2], 'limit': True}], [{**base[2], 'source': 'random'}],
            [{**base[0], 'limit': 3}], [{**base[0], 'title': 'x' * 121}], [{**base[0], 'enabled': 'yes'}],
            [{**base[0], 'onclick': 'x'}],
        ]
        for case in cases:
            with self.subTest(case=str(case)[:60]):
                self.assertTrue(rules.errors(case))


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret', CLOUDINARY_CLOUD_NAME='fixture')
class HomeLayoutApiTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='home-owner', password='fixture')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=1)}
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='home', display_name='Home', bio='Bio.', **self.pub)
        publish_site_settings(owner=self.owner, profile=self.profile, **self.pub)
        self.client = APIClient()
        Service.objects.create(owner=self.owner, profile=self.profile, name='Web apps', slug='web-apps', contribution='I build.',
                               available=True, **self.pub)
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Backend', slug='backend', **self.pub)
        for name, featured in (('python', False), ('Django', True), ('Secret', None)):
            Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name=name, slug=name.lower(),
                                 is_featured=bool(featured), **(self.pub if featured is not None else {}))
        asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'c' * 32, width=10, height=10,
                                          format='png', size=1, alt='Cert', visibility='public', checksum='c' * 64,
                                          upload_status='ready', resource_type='image')
        for year, slug in ((2024, 'old'), (None, 'undated'), (2026, 'new')):
            credential = Credential.objects.create(owner=self.owner, profile=self.profile, title=slug.title(), slug=slug,
                                                   issuer_name='ALX', issued_precision='year' if year else '',
                                                   issued_year=year, verification_status='verified', **self.pub)
            if slug == 'new':
                MediaUsage.objects.create(asset=asset, content_type='core.credential', object_id=credential.pk, role='certificate')
        category = Category.objects.create(owner=self.owner, profile=self.profile, name='Essays', slug='essays', **self.pub)
        for index in range(3):
            Article.objects.create(owner=self.owner, profile=self.profile, author=self.owner, category=category,
                                   title=f'Essay {index}', slug=f'essay-{index}', featured=index == 0,
                                   status='published', publish_at=timezone.now() - timedelta(days=3 - index))

    def save(self, revision, sections):
        return self.client.post('/api/v1/admin/home-layout', {'profile': self.profile.pk, 'expected_revision': revision,
                                                              'sections': sections}, format='json', **self.headers)

    def home(self):
        return self.client.get('/api/v1/public/homepage').json()

    def test_journey_milestones_follow_the_timeline_order_by_date(self):
        # Phase R9: saved in the opposite order to their dates; the home page reads them by date, undated last.
        from core.models import IdentitySection
        for position, (title, year) in enumerate((('Undated', None), ('Latest', 2024), ('Middle', 2019), ('Earliest', 2012))):
            IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='milestone', slug=title.lower(), title=title,
                                           position=position, is_private=False, date_precision='year' if year else '', year=year, **self.pub)
        self.assertEqual([item['title'] for item in self.home()['milestones']], ['Earliest', 'Middle', 'Latest'])

    def test_default_homepage_keeps_the_launch_blocks_and_skips_new_data(self):
        data = self.home()
        self.assertEqual([entry['kind'] for entry in data['layout']], LAUNCH_KINDS)
        self.assertEqual([item['title'] for item in data['articles']], ['Essay 0'])  # featured only, as at launch
        self.assertEqual((data['services'], data['skill_groups'], data['credentials'], data['gallery']), ([], [], [], []))

    def test_saved_layout_drives_the_blocks_and_their_data(self):
        studio = self.client.get(f'/api/v1/admin/home-layout?profile={self.profile.pk}', **self.headers).json()
        self.assertEqual(studio['revision'], 0)
        flags = {item['kind']: item['has_content'] for item in studio['kinds']}
        self.assertTrue(flags['services'] and flags['certifications'] and flags['skills'])
        self.assertFalse(flags['gallery'])
        sections = [
            {'kind': 'certifications', 'enabled': True, 'title': 'Verified learning', 'intro': '', 'limit': 2},
            {'kind': 'services', 'enabled': True, 'title': '', 'intro': 'What I offer', 'limit': 3},
            {'kind': 'skills', 'enabled': True, 'title': '', 'intro': '', 'limit': 4},
            {'kind': 'insights', 'enabled': True, 'title': '', 'intro': '', 'limit': 2, 'source': 'latest'},
            {'kind': 'closing', 'enabled': False, 'title': '', 'intro': ''},
        ]
        response = self.save(0, sections)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['revision'], 1)
        data = self.home()
        self.assertEqual([entry['kind'] for entry in data['layout']], ['certifications', 'services', 'skills', 'insights'])
        self.assertEqual(data['layout'][0]['title'], 'Verified learning')
        self.assertEqual([item['slug'] for item in data['credentials']], ['new', 'old'])  # newest first, undated last, limit 2
        self.assertTrue(data['credentials'][0]['image']['url'].startswith('https://res.cloudinary.com/fixture/'))
        self.assertEqual(data['credentials'][0]['issuer'], 'ALX')
        self.assertEqual(data['services'][0]['title'], 'Web apps')
        self.assertEqual(data['skill_groups'], [{'name': 'Backend', 'skills': ['Django', 'python']}])  # featured first; draft hidden
        self.assertEqual([item['title'] for item in data['articles']], ['Essay 2', 'Essay 1'])  # latest, limit 2
        self.assertEqual(self.save(0, sections).status_code, 409)
        self.assertTrue(ContentAudit.objects.filter(entity_type='homelayout', profile=self.profile).exists())

    def test_invalid_layouts_are_rejected_and_the_studio_is_superuser_only(self):
        self.assertEqual(self.save(0, [{'kind': 'blog', 'enabled': True, 'title': '', 'intro': ''}]).status_code, 400)
        self.assertEqual(self.save(0, 'x').status_code, 400)
        self.assertFalse(HomeLayout.objects.exists())
        self.assertEqual(APIClient().get(f'/api/v1/admin/home-layout?profile={self.profile.pk}').status_code, 403)
        self.assertEqual(APIClient().post('/api/v1/admin/home-layout', {}, format='json').status_code, 403)

    def test_query_count_stays_bounded_with_every_block_on(self):
        sections = [{**rules.default_entry(kind), 'enabled': True} for kind in rules.LAUNCH_ORDER]
        self.save(0, sections)
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(self.client.get('/api/v1/public/homepage').status_code, 200)
        self.assertLessEqual(len(queries), 30, len(queries))
