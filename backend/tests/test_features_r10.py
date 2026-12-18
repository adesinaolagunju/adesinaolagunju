"""Phase R10 (part 1): feature switches, testimonials, service prices and the /links page."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core import home_layout
from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, ContentAudit, MediaAsset, MediaUsage, Project, Service, SiteFeatures, SiteSettings


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret', CLOUDINARY_CLOUD_NAME='fixture')
class FeaturesR10Tests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='r10-owner', password='fixture')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=1)}
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='r10', display_name='R Ten', headline='Builder', bio='Bio.', **self.pub)
        settings = SiteSettings.objects.get(profile=self.profile)
        settings.status, settings.publish_at = 'published', now - timedelta(days=1)
        settings.save()
        self.client = APIClient()
        self.service = Service.objects.create(owner=self.owner, profile=self.profile, name='Web apps', slug='web-apps', **self.pub)
        self.project = Project.objects.create(owner=self.owner, profile=self.profile, title='AiCE', slug='aice', role='Founder', **self.pub)
        self.draft_project = Project.objects.create(owner=self.owner, profile=self.profile, title='Secret', slug='secret', role='Dev')

    # helpers
    def switch(self, **values):
        revision = SiteFeatures.objects.filter(profile=self.profile).values_list('revision', flat=True).first() or 0
        response = self.client.post('/api/v1/admin/site-features', {'profile': self.profile.pk, 'expected_revision': revision,
                                                                     'values': values}, format='json', **self.headers)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def create(self, kind, **body):
        return self.client.post(f'/api/v1/admin/editorial/{kind}', {'profile': self.profile.pk, **body}, format='json', **self.headers)

    def asset(self, letter, visibility='public'):
        return MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + letter * 32, width=10, height=10,
                                         format='png', size=1, alt='Photo', visibility=visibility, checksum=letter * 64,
                                         upload_status='ready', resource_type='image')

    def site(self):
        return self.client.get('/api/v1/public/site-settings/r10').json()

    # features
    def test_everything_starts_off_and_the_switches_are_superuser_only(self):
        self.assertEqual(self.site()['features'], {'testimonials': False, 'service_pricing': False, 'links_page': False,
                                                   'faq': False, 'awards': False, 'languages': False,
                                                   'speaking_page': False, 'library': False})
        self.assertEqual(APIClient().get(f'/api/v1/admin/site-features?profile={self.profile.pk}').status_code, 403)
        self.assertEqual(APIClient().post('/api/v1/admin/site-features', {}, format='json').status_code, 403)
        data = self.switch(testimonials=True)
        self.assertEqual(data['values'], {'testimonials': True, 'service_pricing': False, 'links_page': False,
                                          'faq': False, 'awards': False, 'languages': False,
                                          'speaking_page': False, 'library': False})
        self.assertEqual(self.site()['features']['testimonials'], True)
        stale = self.client.post('/api/v1/admin/site-features', {'profile': self.profile.pk, 'expected_revision': 0,
                                                                  'values': {'links_page': True}}, format='json', **self.headers)
        self.assertEqual(stale.status_code, 409)
        bad = self.client.post('/api/v1/admin/site-features', {'profile': self.profile.pk, 'expected_revision': 1,
                                                                'values': {'blog': True}}, format='json', **self.headers)
        self.assertEqual(bad.status_code, 400)
        self.assertTrue(ContentAudit.objects.filter(entity_type='sitefeatures').exists())

    # prices
    def service_price(self):
        return self.client.get('/api/v1/public/services').json()['results'][0]['price']

    def update_service(self, **changes):
        self.service.refresh_from_db()
        return self.client.patch(f'/api/v1/admin/editorial/services/{self.service.pk}', {'expected_revision': self.service.revision,
                                                                                         **changes}, format='json', **self.headers)

    def test_prices_show_only_when_switched_on_and_set(self):
        self.assertEqual(self.update_service(price_mode='from', price_ngn=500000, price_usd=350).status_code, 200)
        self.assertIsNone(self.service_price())  # feature off
        self.switch(service_pricing=True)
        self.assertEqual(self.service_price(), {'mode': 'from', 'ngn': 500000, 'usd': 350, 'unit': 'project', 'note': ''})
        self.assertEqual(self.update_service(price_mode='quote').status_code, 200)
        self.assertEqual(self.service_price()['mode'], 'quote')
        self.assertEqual(self.update_service(price_mode='hidden').status_code, 200)
        self.assertIsNone(self.service_price())
        missing = self.update_service(price_mode='from', price_ngn=None, price_usd=None)
        self.assertEqual(missing.status_code, 400)
        self.assertEqual(self.update_service(price_mode='from', price_usd=40, price_unit='hour').status_code, 200)
        self.assertEqual(self.service_price()['unit'], 'hour')

    # testimonials
    def test_testimonials_need_permission_and_the_switch(self):
        refused = self.create('testimonials', slug='ada', quote='Great work.', author_name='Ada', status='published', publish_at=None)
        self.assertEqual(refused.status_code, 400)  # permission not confirmed
        private = self.asset('d', visibility='private')
        ok = self.create('testimonials', slug='ada', quote='Great work.', author_name='Ada', author_role='CTO',
                         author_company='Acme', permission_confirmed=True, status='published', publish_at=None,
                         project=self.draft_project.pk, service=self.service.pk, photo=private.pk)
        self.assertEqual(ok.status_code, 201, ok.content)
        self.create('testimonials', slug='bo', quote='Clear teacher.', author_name='Bo', relationship='student', featured=True,
                    permission_confirmed=True, status='published', publish_at=None, project=self.project.pk, photo=self.asset('e').pk)
        self.create('testimonials', slug='draft', quote='Draft.', author_name='Cy', status='draft', publish_at=None)
        self.assertEqual(self.client.get('/api/v1/public/testimonials').json()['results'], [])  # switch off
        self.switch(testimonials=True)
        results = self.client.get('/api/v1/public/testimonials').json()['results']
        self.assertEqual([item['slug'] for item in results], ['bo', 'ada'])  # featured first, drafts hidden
        self.assertEqual(results[0]['project'], 'aice')
        self.assertTrue(results[0]['photo']['url'].startswith('https://res.cloudinary.com/fixture/'))
        self.assertIsNone(results[1]['project'])  # a draft case study is never linked
        self.assertIsNone(results[1]['photo'])  # a private photo is never exposed
        self.assertEqual(results[1]['service'], 'web-apps')
        self.assertEqual(MediaUsage.objects.filter(content_type='core.testimonial', role='photo').count(), 2)

    def test_home_block_shows_testimonials_only_with_the_switch(self):
        self.create('testimonials', slug='ada', quote='Great work.', author_name='Ada', permission_confirmed=True,
                    status='published', publish_at=None)
        sections = [{**home_layout.default_entry('testimonials'), 'enabled': True}]
        self.client.post('/api/v1/admin/home-layout', {'profile': self.profile.pk, 'expected_revision': 0, 'sections': sections},
                         format='json', **self.headers)
        self.assertEqual(self.client.get('/api/v1/public/homepage').json()['testimonials'], [])
        self.switch(testimonials=True)
        self.assertEqual([item['author_name'] for item in self.client.get('/api/v1/public/homepage').json()['testimonials']], ['Ada'])

    # links page
    def test_links_page(self):
        self.assertEqual(self.create('links', slug='bad', title='Bad', url='javascript:alert(1)', status='published',
                                     publish_at=None).status_code, 400)
        self.assertEqual(self.create('links', slug='work', title='See my work', url='/work', highlight=True, position=0,
                                     status='published', publish_at=None).status_code, 201)
        self.create('links', slug='call', title='Book a call', description='30 minutes', url='https://cal.com/me', position=1,
                    status='published', publish_at=None)
        self.create('links', slug='hidden', title='Draft', url='/x', status='draft', publish_at=None)
        self.assertEqual(self.client.get('/api/v1/public/links/r10').status_code, 404)  # switch off
        self.switch(links_page=True)
        data = self.client.get('/api/v1/public/links/r10').json()
        self.assertEqual((data['name'], data['headline']), ('R Ten', 'Builder'))
        self.assertEqual([item['title'] for item in data['links']], ['See my work', 'Book a call'])
        self.assertTrue(data['links'][0]['highlight'])
        self.assertEqual(self.client.get('/api/v1/public/links/nobody').status_code, 404)
