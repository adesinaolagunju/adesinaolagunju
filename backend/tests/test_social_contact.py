from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, SiteSettings, SocialLink


@override_settings(ALLOWED_HOSTS=['testserver'], INTERNAL_AUTH_SECRET='test-secret')
class SocialContactTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.now = timezone.now()
        self.client = APIClient()
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': 'test-secret', 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.profile = create_profile(actor=self.owner, slug='contact-profile', display_name='Contact',
                                      status='published', approved=True, publish_at=self.now - timedelta(minutes=1))
        self.settings = SiteSettings.objects.get(profile=self.profile)
        self.settings.status = 'published'
        self.settings.approved = True
        self.settings.publish_at = self.now - timedelta(minutes=1)
        self.settings.show_social_links = True
        self.settings.save()

    def test_social_link_crud_requires_superuser_and_revision(self):
        anon = APIClient()
        self.assertEqual(anon.get(f'/api/v1/admin/social-links?profile={self.profile.pk}').status_code, 403)
        payload = {'profile': self.profile.pk, 'slug': 'github', 'label': 'GitHub', 'url': 'https://github.com/example',
                   'position': 0, 'status': 'draft', 'approved': False, 'publish_at': None}
        created = self.client.post('/api/v1/admin/social-links', payload, format='json', **self.headers)
        self.assertEqual(created.status_code, 201)
        item = created.json()
        bad_rev = self.client.patch(f"/api/v1/admin/social-links/{item['id']}", {
            'expected_revision': item['revision'] + 9, 'slug': 'github', 'label': 'GitHub', 'url': 'https://github.com/example',
            'position': 0, 'status': 'draft', 'approved': False, 'publish_at': None,
        }, format='json', **self.headers)
        self.assertEqual(bad_rev.status_code, 409)

    def test_social_link_url_must_be_http_or_https(self):
        payload = {'profile': self.profile.pk, 'slug': 'bad', 'label': 'Bad', 'url': 'javascript:alert(1)',
                   'position': 0, 'status': 'draft', 'approved': False, 'publish_at': None}
        response = self.client.post('/api/v1/admin/social-links', payload, format='json', **self.headers)
        self.assertEqual(response.status_code, 400)
        self.assertIn('url', response.json().get('fields', response.json()))

    def test_social_link_archive_not_delete(self):
        link = SocialLink.objects.create(owner=self.owner, profile=self.profile, slug='x', label='X', url='https://example.com/x',
                                          status='published', approved=True, publish_at=self.now - timedelta(minutes=1))
        response = self.client.delete(f'/api/v1/admin/social-links/{link.pk}', {'expected_revision': link.revision}, format='json', **self.headers)
        self.assertEqual(response.status_code, 200)
        link.refresh_from_db()
        self.assertEqual(link.status, 'archived')
        self.assertTrue(SocialLink.objects.filter(pk=link.pk).exists())

    def test_public_contact_fields_and_social_links_respect_switches(self):
        SocialLink.objects.create(owner=self.owner, profile=self.profile, slug='public-link', label='Public',
                                  url='https://example.com/public', status='published', approved=True, publish_at=self.now - timedelta(minutes=1))
        self.settings.contact_email = 'owner@example.com'
        self.settings.show_contact_email = False
        self.settings.whatsapp_number = '+2348012345678'
        self.settings.show_whatsapp = False
        self.settings.location = 'Lagos'
        self.settings.show_location = False
        self.settings.save()
        res = self.client.get('/api/v1/public/site-settings/contact-profile')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data['contact'], {'email': '', 'whatsapp': '', 'location': ''})
        self.assertEqual(len(data['social_links']), 1)

        self.settings.show_contact_email = True
        self.settings.show_whatsapp = True
        self.settings.show_location = True
        self.settings.save()
        data = self.client.get('/api/v1/public/site-settings/contact-profile').json()
        self.assertEqual(data['contact']['email'], 'owner@example.com')
        self.assertEqual(data['contact']['whatsapp'], '+2348012345678')
        self.assertEqual(data['contact']['location'], 'Lagos')

        self.settings.show_social_links = False
        self.settings.save()
        data = self.client.get('/api/v1/public/site-settings/contact-profile').json()
        self.assertEqual(data['social_links'], [])
