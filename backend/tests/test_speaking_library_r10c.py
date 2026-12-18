"""Phase R10 part 3: the /speaking page (topics and past talks) and the /library page (books and quotes)."""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, MediaAsset, MediaUsage, SiteFeatures, SiteSettings, SpeakingEvent


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret', CLOUDINARY_CLOUD_NAME='fixture')
class SpeakingLibraryTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='r10c-owner', password='fixture')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=1)}
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='r10c', display_name='R Ten C', headline='', bio='Bio.', **self.pub)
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

    def asset(self, letter, visibility='public'):
        return MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + letter * 32, width=10, height=10,
                                         format='png', size=1, alt='Cover', visibility=visibility, checksum=letter * 64,
                                         upload_status='ready', resource_type='image')

    def navigation(self):
        return self.client.get('/api/v1/public/site-settings/r10c').json()['navigation']

    def test_topic_validation(self):
        self.assertEqual(self.create('speaking-topics', title='').status_code, 400)
        self.assertEqual(self.create('speaking-topics', title='AI', formats=['karaoke']).status_code, 400)
        self.assertEqual(self.create('speaking-topics', title='AI', formats='talk').status_code, 400)
        self.assertEqual(self.create('speaking-topics', title='AI', formats=['talk', 'talk']).status_code, 400)
        created = self.create('speaking-topics', title='AI', formats=['workshop', 'keynote'])
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(created.json()['formats'], ['keynote', 'workshop'])  # stored in the list's order

    def test_speaking_page_is_hidden_until_switched_on_then_lists_topics_and_talks(self):
        self.create('speaking-topics', title='Teaching code to beginners', summary='What works.', formats=['talk', 'workshop'],
                    audience='Educators', duration='45 minutes')
        self.create('speaking-topics', title='Draft topic', status='draft')
        SpeakingEvent.objects.create(owner=self.owner, profile=self.profile, title='Old talk', slug='old', start_date=date(2022, 5, 1), **self.pub)
        SpeakingEvent.objects.create(owner=self.owner, profile=self.profile, title='New talk', slug='new', start_date=date(2025, 3, 1),
                                     location='Lagos', video_id='abcdefghijk', **self.pub)
        self.assertEqual(self.client.get('/api/v1/public/speaking/r10c').status_code, 404)
        self.assertNotIn('speaking', self.navigation())
        self.switch(speaking_page=True)
        data = self.client.get('/api/v1/public/speaking/r10c').json()
        self.assertEqual([item['title'] for item in data['topics']], ['Teaching code to beginners'])
        self.assertEqual(data['topics'][0]['formats'], [{'key': 'talk', 'label': 'Talk'}, {'key': 'workshop', 'label': 'Workshop'}])
        self.assertEqual([item['title'] for item in data['talks']], ['New talk', 'Old talk'])  # newest first
        self.assertEqual(data['talks'][0]['video_id'], '')  # video rights not approved
        self.assertIn('speaking', self.navigation())
        footer = self.client.get('/api/v1/public/site-settings/r10c').json()['chrome']['footer_links']
        self.assertIn('/speaking', [item['href'] for item in footer])
        self.assertEqual(self.client.get('/api/v1/public/speaking/nobody').status_code, 404)

    def test_library_page_books_and_quotes(self):
        self.assertEqual(self.create('books', title='').status_code, 400)
        self.assertEqual(self.create('books', title='X', shelf='burned').status_code, 400)
        self.assertEqual(self.create('books', title='X', url='javascript:alert(1)').status_code, 400)
        self.assertEqual(self.create('quotes', text=' ').status_code, 400)
        public, private = self.asset('a'), self.asset('b', visibility='private')
        self.create('books', title='Atomic Habits', author='James Clear', shelf='read', note='Small steps.', cover=public.pk, position=1)
        self.create('books', title='Deep Work', author='Cal Newport', shelf='reading', cover=private.pk, position=0)
        self.create('books', title='Hidden', status='draft')
        self.create('quotes', text='Simplicity is prerequisite for reliability.', author='Edsger W. Dijkstra')
        self.assertEqual(MediaUsage.objects.filter(content_type='core.book', role='cover').count(), 2)
        self.assertEqual(self.client.get('/api/v1/public/library/r10c').status_code, 404)
        self.switch(library=True)
        data = self.client.get('/api/v1/public/library/r10c').json()
        self.assertEqual([(item['title'], item['shelf']) for item in data['books']], [('Deep Work', 'reading'), ('Atomic Habits', 'read')])
        self.assertIsNone(data['books'][0]['cover'])  # a private image is never exposed
        self.assertTrue(data['books'][1]['cover']['url'].startswith('https://res.cloudinary.com/fixture/'))
        self.assertEqual(data['quotes'], [{'text': 'Simplicity is prerequisite for reliability.', 'author': 'Edsger W. Dijkstra', 'source': ''}])
        self.assertIn('library', self.navigation())
