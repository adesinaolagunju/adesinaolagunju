"""Phase R11 part 1: import from JSON Resume and LinkedIn, export everything and the résumé."""
import io
import json
import zipfile
from datetime import timedelta

from django.apps import apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core import portability
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import (AdminSession, Award, CareerOrganization, ContactMessage, Credential, Education, Experience, Language,
                         SiteProfile, Skill, SkillGroup)
from tests.helpers import publish_site_settings

PREVIEW, APPLY, EXPORT, RESUME = '/api/v1/admin/import/preview', '/api/v1/admin/import/apply', '/api/v1/admin/export', '/api/v1/admin/export/json-resume'

RESUME_DOC = {
    'basics': {'name': 'Ada Example', 'label': 'Engineer'},
    'work': [
        {'name': 'Acme Ltd', 'position': 'Lead engineer', 'startDate': '2021-03', 'highlights': ['Shipped the app', 'x' * 600]},
        {'name': 'Beta Co', 'position': 'Engineer', 'startDate': '2018', 'endDate': '2021-02-28', 'summary': 'Built things.\nMany.'},
        {'name': 'Gamma', 'position': 'Intern'},
    ],
    'volunteer': [{'organization': 'Code Club', 'position': 'Mentor', 'startDate': '2019-09'}],
    'education': [{'institution': 'University of Lagos', 'studyType': 'BSc', 'area': 'Computer Science', 'startDate': '2012', 'endDate': '2016', 'score': '4.5/5'}],
    'skills': [{'name': 'Backend', 'keywords': ['Python', 'Django']}, {'name': 'Leadership'}],
    'certificates': [{'name': 'Cloud Practitioner', 'issuer': 'Amazon Web Services', 'date': '2023-04-11', 'url': 'https://aws.example/v/1'},
                     {'name': 'No date cert', 'issuer': 'Somebody'}],
    'awards': [{'title': 'Best newcomer', 'awarder': 'Acme Ltd', 'date': '2022-01-01'}],
    'languages': [{'language': 'English', 'fluency': 'Native speaker'}, {'language': 'French', 'fluency': 'Je me débrouille'}],
}


class ReadingTests(SimpleTestCase):
    def test_dates_keep_their_precision_and_never_invent_parts(self):
        cases = {'2019': ('year', 2019, None, None), '2019-03': ('month', 2019, 3, None), '2019-03-04': ('day', 2019, 3, 4),
                 'Mar 2019': ('month', 2019, 3, None), 'September 2020': ('month', 2020, 9, None), '03/2019': ('month', 2019, 3, None),
                 '4 Mar 2019': ('day', 2019, 3, 4), '2019-03-04T10:00:00Z': ('day', 2019, 3, 4)}
        for text, (precision, year, month, day) in cases.items():
            with self.subTest(text=text):
                self.assertEqual(portability.parse_date(text), {'precision': precision, 'year': year, 'month': month, 'day': day})
        for text in ('', 'Present', 'soon', '2019-13', '2019-02-30', '1800', None, ['2019']):
            with self.subTest(text=text):
                self.assertIsNone(portability.parse_date(text))

    def test_json_resume_maps_every_section(self):
        source, items = portability.read_file('resume.json', json.dumps(RESUME_DOC).encode())
        self.assertEqual(source, 'JSON Resume')
        kinds = [item['kind'] for item in items]
        self.assertEqual(kinds.count('job'), 4)
        self.assertEqual([item['data']['name'] for item in items if item['kind'] == 'skill'], ['Python', 'Django', 'Leadership'])
        self.assertEqual([item['data']['group'] for item in items if item['kind'] == 'skill'], ['Backend', 'Backend', 'Skills'])
        lead = items[0]['data']
        self.assertTrue(lead['is_current'])
        self.assertEqual(lead['achievements'][1], 'x' * 500)  # cut to the field's length
        mentor = next(item['data'] for item in items if item['kind'] == 'job' and item['data']['role'] == 'Mentor')
        self.assertEqual(mentor['employment_type'], 'Volunteer')
        school = next(item['data'] for item in items if item['kind'] == 'education')
        self.assertEqual((school['degree'], school['field_of_study'], school['summary']), ('BSc', 'Computer Science', 'Grade: 4.5/5'))
        languages = [item['data'] for item in items if item['kind'] == 'language']
        self.assertEqual([(lang['proficiency'], lang['stated']) for lang in languages], [('native', 'Native speaker'), ('professional', 'Je me débrouille')])

    def test_linkedin_zip_reads_the_known_files_and_skips_notes_above_the_header(self):
        raw = io.BytesIO()
        with zipfile.ZipFile(raw, 'w') as archive:
            archive.writestr('Positions.csv', 'Company Name,Title,Description,Location,Started On,Finished On\nAcme Ltd,Engineer,"Did, things",Lagos,Mar 2019,\n')
            archive.writestr('Skills.csv', 'Name\nPython\nSQL\n')
            archive.writestr('Certifications.csv', 'Name,Url,Authority,Started On,Finished On,License Number\nCKA,https://cncf.example/1,CNCF,Jan 2022,Jan 2025,LF-1\n')
            archive.writestr('Languages.csv', 'Name,Proficiency\nYoruba,Native or bilingual proficiency\n')
            archive.writestr('Connections.csv', 'Notes:\n"Ignored"\n\nFirst Name,Last Name\nA,B\n')
            archive.writestr('Education.csv', 'Notes about this file\nSchool Name,Start Date,End Date,Notes,Degree Name,Activities\nUnilag,2012,2016,,BSc,\n')
        source, items = portability.read_file('Basic_LinkedInDataExport.zip', raw.getvalue())
        self.assertEqual(source, 'LinkedIn export')
        by_kind = {}
        for item in items:
            by_kind.setdefault(item['kind'], []).append(item['data'])
        self.assertEqual((by_kind['job'][0]['role'], by_kind['job'][0]['organization'], by_kind['job'][0]['summary'], by_kind['job'][0]['is_current']),
                         ('Engineer', 'Acme Ltd', 'Did, things', True))
        self.assertEqual([skill['name'] for skill in by_kind['skill']], ['Python', 'SQL'])
        self.assertEqual(by_kind['credential'][0]['expires'], {'precision': 'month', 'year': 2025, 'month': 1, 'day': None})
        self.assertEqual(by_kind['credential'][0]['credential_id'], 'LF-1')
        self.assertEqual(by_kind['language'][0]['proficiency'], 'native')
        self.assertEqual(by_kind['education'][0]['degree'], 'BSc')

    def test_unreadable_and_dangerous_files_are_refused_with_a_reason(self):
        with self.assertRaisesMessage(portability.ImportFileError, 'No LinkedIn files found'):
            raw = io.BytesIO()
            with zipfile.ZipFile(raw, 'w') as archive:
                archive.writestr('photo.jpg', b'x')
            portability.read_file('export.zip', raw.getvalue())
        bomb = io.BytesIO()
        with zipfile.ZipFile(bomb, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr('Skills.csv', 'Name\n' + 'a' * (portability.MAX_MEMBER_BYTES + 10))
        with self.assertRaisesMessage(portability.ImportFileError, 'too large'):
            portability.read_file('export.zip', bomb.getvalue())
        many = io.BytesIO()
        with zipfile.ZipFile(many, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
            for number in range(30):
                archive.writestr(f'copy{number}/Skills.csv', 'Name\nPython\n')
        with self.assertRaisesMessage(portability.ImportFileError, 'too much in it'):
            portability.read_file('export.zip', many.getvalue())
        huge = 'Name\n' + ''.join(f'Skill {number}\n' for number in range(5000))
        _, items = portability.read_file('Skills.csv', huge.encode())
        self.assertEqual(len(items), portability.MAX_ITEMS + 1)   # reading stops; the preview then refuses the file
        for name, raw, message in (('resume.json', b'{"work": ', 'cannot be read'), ('resume.json', b'[]', 'not a JSON Resume'),
                                   ('resume.json', b'{"name": "x"}', 'No r\u00e9sum\u00e9 sections'), ('cv.pdf', b'%PDF', 'Use a JSON Resume file'),
                                   ('Connections.csv', b'First Name\nA', "Use one of LinkedIn's files"), ('x.zip', b'PK\x03\x04garbage', 'cannot be opened')):
            with self.subTest(name=name, raw=raw[:10]), self.assertRaisesMessage(portability.ImportFileError, message):
                portability.read_file(name, raw)
        with self.assertRaisesMessage(portability.ImportFileError, 'larger than 8 MB'):
            portability.read_file('big.json', b' ' * (portability.MAX_FILE_BYTES + 1))

    def test_data_coming_back_from_the_browser_is_checked_again(self):
        data, problem = portability.clean_data('job', {'role': 'Engineer', 'start': {'precision': 'month', 'year': 2020, 'month': 13, 'day': None}})
        self.assertEqual((data['start'], problem), (None, 'No start date: add this role by hand.'))
        data, _ = portability.clean_data('credential', {'title': 'X', 'issued': {'precision': 'year', 'year': 2020}, 'verified_url': 'javascript:alert(1)'})
        self.assertEqual(data['verified_url'], '')
        data, _ = portability.clean_data('language', {'name': 'Igbo', 'proficiency': 'godlike'})
        self.assertEqual(data['proficiency'], 'professional')
        self.assertEqual(portability.clean_data('project', {}), ({}, 'Unknown kind of item.'))


@override_settings(ALLOWED_HOSTS=['testserver'], PUBLIC_SITE_URL='https://ada.example')
class ImportExportApiTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='port-owner', password='pw')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=2)}
        self.profile = create_profile(actor=self.owner, slug='ada', display_name='Ada Example', headline='Engineer', bio='Bio.', **self.pub)
        publish_site_settings(profile=self.profile, **self.pub)
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET, 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.client = APIClient()

    def upload(self, content, name='resume.json', profile=None):
        return self.client.post(PREVIEW, {'profile': (profile or self.profile).pk, 'file': SimpleUploadedFile(name, content)}, format='multipart', **self.headers)

    def test_preview_marks_new_duplicates_and_problems_and_writes_nothing(self):
        acme = CareerOrganization.objects.create(owner=self.owner, profile=self.profile, name='ACME LTD', slug='acme', **self.pub)
        Experience.objects.create(owner=self.owner, profile=self.profile, organization=acme, role='Lead Engineer', slug='lead',
                                  start_precision='year', start_year=2021, is_current=True)
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Backend', slug='backend')
        Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='python', slug='python')
        before = (Experience.objects.count(), Skill.objects.count(), CareerOrganization.objects.count())

        response = self.upload(json.dumps(RESUME_DOC).encode())
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        items = {item['title']: item for item in response.json()['items']}
        self.assertEqual(response.json()['source'], 'JSON Resume')
        self.assertEqual((items['Lead engineer']['state'], items['Lead engineer']['note']), ('duplicate', 'Already in your Studio.'))
        self.assertEqual(items['Python']['state'], 'duplicate')
        self.assertEqual(items['Django']['state'], 'new')
        self.assertEqual((items['Intern']['state'], items['Intern']['note']), ('problem', 'No start date: add this role by hand.'))
        self.assertEqual((items['No date cert']['state'], items['No date cert']['note']), ('problem', 'No issue date: add this credential by hand.'))
        self.assertEqual(items['Engineer']['detail'], 'Beta Co · 2018 – 28 Feb 2021')
        self.assertEqual(items['French']['detail'], 'Professional working (the file says “Je me débrouille”)')
        self.assertEqual(before, (Experience.objects.count(), Skill.objects.count(), CareerOrganization.objects.count()))

    def test_apply_creates_drafts_reuses_organisations_and_groups_and_is_all_or_nothing(self):
        CareerOrganization.objects.create(owner=self.owner, profile=self.profile, name='acme ltd', slug='acme-ltd', **self.pub)
        items = [item for item in self.upload(json.dumps(RESUME_DOC).encode()).json()['items'] if item['state'] == 'new']
        bad = items + [{'kind': 'job', 'data': {'role': 'Ghost', 'start': None}}]
        response = self.client.post(APPLY, {'profile': self.profile.pk, 'items': bad}, format='json', **self.headers)
        self.assertEqual(response.status_code, 400)
        self.assertIn('“Ghost”: No start date', response.content.decode())
        self.assertEqual(Experience.objects.count(), 0)  # nothing half-imported

        response = self.client.post(APPLY, {'profile': self.profile.pk, 'items': items}, format='json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()['created'], {'job': 3, 'education': 1, 'skill': 3, 'credential': 1, 'award': 1, 'language': 2})
        for model in (Experience, Education, Skill, Credential, Award, Language, SkillGroup):
            with self.subTest(model=model.__name__):
                self.assertFalse(model.objects.filter(profile=self.profile).exclude(status='draft').exists())
        self.assertEqual(CareerOrganization.objects.filter(profile=self.profile, name__iexact='acme ltd').count(), 1)  # reused, not doubled
        lead = Experience.objects.get(role='Lead engineer')
        self.assertEqual((lead.organization.slug, lead.start_precision, lead.start_year, lead.start_month, lead.is_current), ('acme-ltd', 'month', 2021, 3, True))
        cert = Credential.objects.get(title='Cloud Practitioner')
        self.assertEqual((cert.organization.name, cert.issued_precision, cert.issued_day, cert.verification_status, cert.verified_url),
                         ('Amazon Web Services', 'day', 11, 'unverified', 'https://aws.example/v/1'))
        self.assertEqual(sorted(SkillGroup.objects.filter(profile=self.profile).values_list('name', flat=True)), ['Backend', 'Skills'])
        # Importing the same file again finds everything already there.
        again = self.upload(json.dumps(RESUME_DOC).encode()).json()['items']
        self.assertFalse([item['title'] for item in again if item['state'] == 'new'])

    def test_export_has_every_profile_model_and_leaves_out_security_data(self):
        ContactMessage.objects.create(name='Visitor', email='visitor@example.com', subject='Hello', message='A private message.')
        Award.objects.create(owner=self.owner, profile=self.profile, title='Prize', **self.pub)
        response = self.client.get(f'{EXPORT}?profile={self.profile.pk}', **self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertIn('attachment; filename="ada-site-export-', response['Content-Disposition'])
        data = response.json()
        self.assertEqual(data['content']['core.siteprofile'][0]['display_name'], 'Ada Example')
        self.assertEqual(data['content']['core.award'][0]['title'], 'Prize')
        for label in ('core.adminsession', 'core.admintwofactor', 'core.adminrecoverycode', 'core.adminauditevent', 'core.contentaudit', 'core.contactmessage'):
            self.assertNotIn(label, data['content'])
        self.assertIn('inbox messages (only with "include messages")', data['not_included'])
        self.assertNotIn('password', json.dumps(data).lower())
        with_messages = self.client.get(f'{EXPORT}?profile={self.profile.pk}&messages=1', **self.headers).json()
        self.assertEqual(with_messages['content']['core.contactmessage'][0]['message'], 'A private message.')
        self.assertTrue(with_messages['includes_messages'])

    def test_every_model_is_either_exported_or_deliberately_left_out(self):
        for model in apps.get_app_config('core').get_models():
            with self.subTest(model=model.__name__):
                direct = any(field.name == 'profile' and field.related_model is SiteProfile for field in model._meta.fields)
                classified = (model is SiteProfile or direct or model.__name__ in portability.EXPORT_BY_PARENT
                              or model in portability.EXPORT_WHOLE or model in portability.EXPORT_EXCLUDED)
                self.assertTrue(classified, f'{model.__name__}: add it to the export or to EXPORT_EXCLUDED in core/portability.py')

    def test_json_resume_export_has_only_public_content_and_imports_back(self):
        acme = CareerOrganization.objects.create(owner=self.owner, profile=self.profile, name='Acme', slug='acme', website='https://acme.example', **self.pub)
        Experience.objects.create(owner=self.owner, profile=self.profile, organization=acme, role='Engineer', slug='eng', start_precision='month',
                                  start_year=2020, start_month=5, is_current=True, achievements=['Did it'], **self.pub)
        Experience.objects.create(owner=self.owner, profile=self.profile, role='Secret role', slug='secret', start_precision='year', start_year=2019)
        Experience.objects.create(owner=self.owner, profile=self.profile, role='Confidential', slug='conf', start_precision='year', start_year=2018,
                                  is_confidential=True, **self.pub)
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Backend', slug='backend', **self.pub)
        Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Python', slug='python', **self.pub)
        Language.objects.create(owner=self.owner, profile=self.profile, name='Yoruba', proficiency='native', **self.pub)
        response = self.client.get(f'{RESUME}?profile={self.profile.pk}', **self.headers)
        self.assertEqual(response.status_code, 200)
        resume = response.json()
        self.assertEqual(resume['basics'], {'name': 'Ada Example', 'label': 'Engineer', 'summary': 'Bio.', 'url': 'https://ada.example'})
        self.assertEqual(resume['work'], [{'name': 'Acme', 'position': 'Engineer', 'url': 'https://acme.example', 'startDate': '2020-05', 'highlights': ['Did it']}])
        self.assertEqual(resume['skills'], [{'name': 'Backend', 'keywords': ['Python']}])
        self.assertEqual(resume['languages'], [{'language': 'Yoruba', 'fluency': 'Native'}])
        # Round trip into another profile: the same items come back.
        other = create_profile(actor=self.owner, slug='other', display_name='Other')
        items = self.upload(json.dumps(resume).encode(), profile=other).json()['items']
        self.assertEqual([(item['kind'], item['title'], item['state']) for item in items],
                         [('job', 'Engineer', 'new'), ('skill', 'Python', 'new'), ('language', 'Yoruba', 'new')])

    def test_bad_requests_are_refused(self):
        self.assertEqual(self.client.post(PREVIEW, {'profile': self.profile.pk}, format='multipart', **self.headers).status_code, 400)
        self.assertEqual(self.upload(b'{}', profile=SiteProfile(pk=999999)).status_code, 400)
        self.assertIn('No r\u00e9sum\u00e9 sections', self.upload(b'{"x": 1}').content.decode())
        too_many = self.upload(('Name\n' + ''.join(f'Skill {number}\n' for number in range(600))).encode(), name='Skills.csv')
        self.assertEqual(too_many.status_code, 400)
        self.assertIn('at most 500 can be imported at once', too_many.json()['error'])
        self.assertEqual(self.client.post(APPLY, {'profile': self.profile.pk, 'items': []}, format='json', **self.headers).status_code, 400)
        self.assertEqual(self.client.post(APPLY, {'profile': self.profile.pk, 'items': [{'kind': 'user', 'data': {}}]}, format='json', **self.headers).status_code, 400)
        for path in (f'{EXPORT}?profile={self.profile.pk}', f'{RESUME}?profile={self.profile.pk}'):
            self.assertEqual(self.client.get(path).status_code, 403)
