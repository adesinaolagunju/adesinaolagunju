"""Enquiry types are a table the owner adds to from the Studio; services and the contact form use them."""
import io
import json
import uuid
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.models import AdminSession, ContactMessage, EnquiryType, Project, Service
from tests.test_phase5b import _profile

BUILT_IN = ['Collaboration', 'Job', 'Mobile app', 'Teaching or speaking', 'Web project', 'Other']


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture', RESEND_API_KEY='fixture-key',
                   DEFAULT_FROM_EMAIL='sender@example.com', CONTACT_RECEIVER_EMAIL='recipient@example.com')
class EnquiryTypeTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner = get_user_model().objects.create_superuser(username='enquiry-owner', password='fixture')
        self.profile = _profile(self.owner)
        session = AdminSession.objects.create(user=self.owner, expires_at=timezone.now() + timedelta(days=1))
        self.admin = APIClient()
        self.admin.credentials(HTTP_X_INTERNAL_AUTH=settings.INTERNAL_AUTH_SECRET,
                               HTTP_AUTHORIZATION='Bearer ' + issue_token(session, 'access'))

    def add(self, label):
        return self.admin.post('/api/v1/admin/editorial/enquiry-types', {'label': label}, format='json')

    def labels(self):
        return [item['label'] for item in self.admin.get('/api/v1/admin/editorial/enquiry-types').json()['results']]

    def test_the_six_old_types_exist_alphabetical_with_other_last(self):
        self.assertEqual(self.labels(), BUILT_IN)

    def test_owner_adds_a_type_with_a_generated_code(self):
        response = self.add('  Consulting   retainer ')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json(), {'value': 'consulting_retainer', 'label': 'Consulting retainer'})
        self.assertEqual(self.labels()[:2], ['Collaboration', 'Consulting retainer'])
        self.assertEqual(self.labels()[-1], 'Other')

    def test_same_label_is_reused_and_a_taken_code_gets_a_number(self):
        self.assertEqual(self.add('job').json(), {'value': 'job', 'label': 'Job'})
        EnquiryType.objects.create(code='audit', label='Audit (old)')
        self.assertEqual(self.add('Audit').json()['value'], 'audit_2')
        self.assertEqual(EnquiryType.objects.filter(label__iexact='job').count(), 1)

    def test_blank_label_and_anonymous_callers_are_refused(self):
        self.assertEqual(self.add('   ').status_code, 400)
        response = APIClient().post('/api/v1/admin/editorial/enquiry-types', {'label': 'Sneaky'}, format='json')
        self.assertIn(response.status_code, (401, 403))
        self.assertFalse(EnquiryType.objects.filter(label='Sneaky').exists())

    def test_the_public_site_lists_the_types_for_the_contact_form(self):
        self.add('Consulting')
        payload = self.client.get(f'/api/v1/public/site-settings/{self.profile.slug}').json()
        self.assertEqual(payload['enquiry_types'][0], {'value': 'collaboration', 'label': 'Collaboration'})
        self.assertIn({'value': 'consulting', 'label': 'Consulting'}, payload['enquiry_types'])
        self.assertEqual(payload['enquiry_types'][-1], {'value': 'other', 'label': 'Other'})

    @patch('core.contact_views.urllib.request.urlopen')
    def test_contact_form_accepts_a_new_type_and_refuses_an_unknown_one(self, send):
        send.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture-delivery"}')
        self.add('Consulting')
        data = {'name': 'Fixture sender', 'email': 'visitor@example.com', 'subject': 'Fixture subject',
                'message': 'Illustrative fixture message.', 'consent': True, 'website': ''}
        post = lambda kind: self.client.post('/api/v1/public/contact', {**data, 'submission_key': str(uuid.uuid4()),
                                             'enquiry_type': kind}, content_type='application/json')
        self.assertEqual(post('consulting').status_code, 202)
        self.assertEqual(ContactMessage.objects.get().enquiry_type, 'consulting')
        self.assertIn('[Consulting] New enquiry from', json.loads(send.call_args.args[0].data)['subject'])
        self.assertEqual(post('not_a_type').status_code, 400)
        self.assertEqual(ContactMessage.objects.count(), 1)

    def test_service_takes_a_new_type_and_several_related_case_studies(self):
        self.add('Consulting')
        pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}
        projects = [Project.objects.create(profile=self.profile, owner=self.owner, slug=f'case-{n}', title=f'Case {n}',
                                           role='Dev', **pub) for n in (1, 2, 3)]
        payload = {'profile': self.profile.pk, 'name': 'Advice', 'slug': 'advice', 'available': True,
                   'enquiry_type': 'consulting', 'related_projects': [p.pk for p in projects], **pub}
        response = self.admin.post('/api/v1/admin/editorial/services', payload, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        service = Service.objects.get(slug='advice')
        self.assertEqual(service.enquiry_type, 'consulting')
        self.assertEqual(sorted(service.related_projects.values_list('slug', flat=True)), ['case-1', 'case-2', 'case-3'])
        public = self.client.get('/api/v1/public/services').json()['results'][0]
        self.assertEqual([item['slug'] for item in public['related_projects']], ['case-1', 'case-2', 'case-3'])

    def test_service_refuses_an_unknown_type(self):
        payload = {'profile': self.profile.pk, 'name': 'Odd', 'slug': 'odd', 'enquiry_type': 'nope', 'status': 'draft',
                   'publish_at': None}
        response = self.admin.post('/api/v1/admin/editorial/services', payload, format='json')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertIn('enquiry_type', response.json().get('fields', response.json()))
