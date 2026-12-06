from datetime import timedelta

from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, SiteSettings


@override_settings(ALLOWED_HOSTS=['testserver'])
class EditorialTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='editorial-owner', password='fixture')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='editorial-profile', display_name='Fixture',
                                      status='published', publish_at=self.now - timedelta(days=1))
        self.settings = publish_site_settings(owner=self.owner, profile=self.profile, status='published',
                                                    publish_at=self.now - timedelta(days=1))
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def post(self, kind, payload):
        return self.client.post(f'/api/v1/admin/editorial/{kind}', payload, content_type='application/json', **self.headers)

    def test_publication_redaction_and_availability(self):
        for kind in ('influences', 'services'):
            private = {'profile': self.profile.pk, 'name': 'Private fixture', 'slug': 'private'}
            if kind == 'influences':
                private['private_note'] = 'PRIVATE THIRD PARTY NOTE'
            self.assertEqual(self.post(kind, private).status_code, 201)
            public = {**private, 'name': 'Approved fixture', 'slug': 'public', 'status': 'published',
                      'publish_at': self.now.isoformat()}
            if kind == 'services':
                public.update({'available': False, 'enquiry_url': 'https://example.com/private-enquiry'})
            response = self.post(kind, public)
            self.assertEqual(response.status_code, 201, response.content)
            listing = self.client.get(f'/api/v1/public/{kind}')
            self.assertEqual(listing.status_code, 200)
            self.assertEqual([row['name'] for row in listing.json()['results']], ['Approved fixture'])
            self.assertNotIn('PRIVATE THIRD PARTY NOTE', str(listing.json()))
            if kind == 'services':
                self.assertEqual(listing.json()['results'][0]['enquiry_url'], '')
            stale = self.client.patch(f'/api/v1/admin/editorial/{kind}/{response.json()["id"]}',
                                      {'expected_revision': 999, 'name': 'Stale'},
                                      content_type='application/json', **self.headers)
            self.assertEqual(stale.status_code, 409)
        # Site settings no longer gate public content; the profile is the live switch.
        self.profile.status = 'draft'
        self.profile.save()
        self.assertEqual(self.client.get('/api/v1/public/services').status_code, 404)

    def test_bad_links_and_permissions(self):
        for kind, field in (('influences', 'book_url'), ('influences', 'public_url'), ('services', 'enquiry_url')):
            for url in ('javascript:alert(1)', 'https://user:password@example.com'):
                response = self.post(kind, {'profile': self.profile.pk, 'name': 'Invalid', 'slug': 'invalid', field: url})
                self.assertEqual(response.status_code, 400, response.content)
        response = self.client.get('/api/v1/admin/editorial/influences')
        self.assertEqual(response.status_code, 403)

    def test_confirmed_service_and_book_reference(self):
        published = {'status': 'published', 'publish_at': self.now.isoformat()}
        influence = self.post('influences', {'profile': self.profile.pk, 'name': 'Fixture author', 'slug': 'author',
            'book_title': 'Fixture book', 'book_url': 'https://example.com/book', 'private_note': 'HIDDEN', **published})
        self.assertEqual(influence.status_code, 201, influence.content)
        service = self.post('services', {'profile': self.profile.pk, 'name': 'Fixture service', 'slug': 'service',
            'available': True, 'enquiry_url': 'https://example.com/enquire', **published})
        self.assertEqual(service.status_code, 201, service.content)
        self.assertEqual(self.client.get('/api/v1/public/influences').json()['results'][0]['book_title'], 'Fixture book')
        self.assertEqual(self.client.get('/api/v1/public/services').json()['results'][0]['enquiry_url'], 'https://example.com/enquire')
