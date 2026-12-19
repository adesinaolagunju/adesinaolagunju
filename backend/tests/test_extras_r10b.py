"""Phase R10 part 2: stats band, How I work steps, FAQ, awards and languages."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core import home_layout
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, ContentAudit, SiteFeatures, SiteSettings


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret')
class ExtrasR10bTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='r10b-owner', password='fixture')
        now = timezone.now()
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='r10b', display_name='R Ten B', headline='', bio='Bio.',
                                      status='published', publish_at=now - timedelta(days=1))
        settings = SiteSettings.objects.get(profile=self.profile)
        settings.status, settings.publish_at = 'published', now - timedelta(days=1)
        settings.save()
        self.client = APIClient()

    def create(self, kind, status='published', **body):
        return self.client.post(f'/api/v1/admin/editorial/{kind}', {'profile': self.profile.pk, 'status': status, 'publish_at': None,
                                                                    **body}, format='json', **self.headers)

    def switch(self, **values):
        revision = SiteFeatures.objects.filter(profile=self.profile).values_list('revision', flat=True).first() or 0
        response = self.client.post('/api/v1/admin/site-features', {'profile': self.profile.pk, 'expected_revision': revision,
                                                                     'values': values}, format='json', **self.headers)
        self.assertEqual(response.status_code, 200, response.content)

    def extras(self):
        return self.client.get('/api/v1/public/extras').json()

    def test_required_fields_and_validation(self):
        self.assertEqual(self.create('stats', value='', label='Students').status_code, 400)
        self.assertEqual(self.create('stats', value='120', label='').status_code, 400)
        self.assertEqual(self.create('process-steps', title='  ').status_code, 400)
        self.assertEqual(self.create('faqs', question='Why?', answer='').status_code, 400)
        self.assertEqual(self.create('faqs', question='Why?', answer='Because.', scope='blog').status_code, 400)
        self.assertEqual(self.create('awards', title='Prize', url='javascript:alert(1)').status_code, 400)
        self.assertEqual(self.create('awards', title='Prize', year=1800).status_code, 400)
        self.assertEqual(self.create('languages', name='Yoruba', proficiency='perfect').status_code, 400)
        self.assertEqual(self.create('languages', name='Yoruba', proficiency='native').status_code, 201)
        self.assertTrue(ContentAudit.objects.filter(entity_type='language').exists())
        self.assertEqual(APIClient().get('/api/v1/admin/editorial/stats').status_code, 403)

    def test_steps_are_public_and_ordered_drafts_hidden(self):
        self.assertEqual(self.extras()['process_steps'], [])  # the Services page then shows its default steps
        self.create('process-steps', title='Build', description='Weekly demos.', position=2)
        self.create('process-steps', title='Scope', position=1)
        self.create('process-steps', title='Secret', status='draft', position=0)
        self.assertEqual([item['title'] for item in self.extras()['process_steps']], ['Scope', 'Build'])

    def test_faq_awards_and_languages_need_their_switch(self):
        self.create('faqs', question='Do you work remotely?', answer='Yes.', scope='contact')
        self.create('awards', title='Best teacher', issuer='AiCE', year=2025, url='https://example.com/award')
        self.create('languages', name='English', proficiency='fluent', position=1)
        self.create('languages', name='Yoruba', proficiency='native', position=0)
        data = self.extras()
        self.assertEqual((data['faqs'], data['awards'], data['languages']), ([], [], []))
        self.switch(faq=True, awards=True, languages=True)
        data = self.extras()
        self.assertEqual(data['faqs'], [{'question': 'Do you work remotely?', 'answer': 'Yes.', 'scope': 'contact'}])
        self.assertEqual(data['awards'][0]['title'], 'Best teacher')
        self.assertEqual([(item['name'], item['proficiency_label']) for item in data['languages']],
                         [('Yoruba', 'Native'), ('English', 'Fluent')])

    def test_resume_pdf_lists_awards_and_languages_only_when_switched_on(self):
        """Phase R7: the résumé PDF carries the awards and languages promised in report 80."""
        settings = SiteSettings.objects.get(profile=self.profile)
        settings.show_resume = True
        settings.save()
        self.create('awards', title='Best teacher', issuer='AiCE', year=2025)
        self.create('awards', title='Hidden prize', status='draft')
        self.create('languages', name='Yoruba', proficiency='native')
        pdf = self.client.get('/api/v1/public/resume/r10b/pdf')
        self.assertEqual(pdf.status_code, 200)
        self.assertNotIn(b'Best teacher', pdf.content)
        self.assertNotIn(b'Yoruba', pdf.content)
        self.switch(awards=True, languages=True)
        pdf = self.client.get('/api/v1/public/resume/r10b/pdf').content
        for text in (b'Awards', b'Best teacher', b'AiCE, 2025', b'Languages', rb'Yoruba \(Native\)'):
            self.assertIn(text, pdf)
        self.assertNotIn(b'Hidden prize', pdf)

    def test_stats_band_follows_the_home_block(self):
        self.create('stats', value='120', suffix='+', label='Students taught', source_note='Cohort registers', position=0)
        self.create('stats', value='5', label='Products shipped', position=1)
        self.assertEqual(self.client.get('/api/v1/public/homepage').json()['stats'], [])  # block off by default
        sections = [{**home_layout.default_entry('stats'), 'enabled': True, 'limit': 2}]
        saved = self.client.post('/api/v1/admin/home-layout', {'profile': self.profile.pk, 'expected_revision': 0, 'sections': sections},
                                 format='json', **self.headers)
        self.assertEqual(saved.status_code, 200, saved.content)
        stats = self.client.get('/api/v1/public/homepage').json()['stats']
        self.assertEqual(stats, [{'value': '120', 'suffix': '+', 'label': 'Students taught'}, {'value': '5', 'suffix': '', 'label': 'Products shipped'}])
        self.assertNotIn('source_note', str(stats))  # the private note never leaves the Studio
        kinds = {kind['kind']: kind for kind in self.client.get(f'/api/v1/admin/home-layout?profile={self.profile.pk}', **self.headers).json()['kinds']}
        self.assertTrue(kinds['stats']['has_content'])
