"""Phase 5b: initiative stage, service fields and privacy, contact enquiry type and notification subject."""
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
from core.models import AdminSession, ContactMessage, Initiative, Project, Service, SiteProfile, Skill, SkillGroup
from tests.helpers import publish_site_settings


def _profile(owner, slug='fixture'):
    now = timezone.now()
    profile = SiteProfile.objects.create(owner=owner, slug=slug, display_name='Fixture', status='published',
                                         publish_at=now - timedelta(days=1))
    publish_site_settings(profile=profile, status='published', publish_at=now - timedelta(days=1))
    return profile


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class InitiativeStageTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='stage-owner', password='fixture')
        self.profile = _profile(self.owner)
        self.pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}

    def test_stage_defaults_to_active_and_is_public(self):
        Initiative.objects.create(owner=self.owner, profile=self.profile, title='Default', slug='default', **self.pub)
        Initiative.objects.create(owner=self.owner, profile=self.profile, title='Lab', slug='lab',
                                  stage='experiment', **self.pub)
        payload = self.client.get('/api/v1/public/professional/initiatives').json()
        stages = {item['slug']: item['stage'] for item in payload['results']}
        self.assertEqual(stages, {'default': 'active', 'lab': 'experiment'})

    def test_unknown_stage_is_rejected(self):
        item = Initiative(owner=self.owner, profile=self.profile, title='Bad', slug='bad', stage='someday')
        with self.assertRaises(Exception):
            item.full_clean()


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class ServicePayloadTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='service-owner', password='fixture')
        self.profile = _profile(self.owner)
        self.pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}
        self.public_project = Project.objects.create(profile=self.profile, owner=self.owner, slug='public-case',
                                                     title='Public case', role='Dev', **self.pub)
        self.private_project = Project.objects.create(profile=self.profile, owner=self.owner, slug='secret-case',
                                                      title='Confidential case', role='Dev',
                                                      is_confidential=True, **self.pub)
        self.service = Service.objects.create(
            owner=self.owner, profile=self.profile, name='Web build', slug='web-build', available=True,
            contribution='Summary of the work.', deliverables='Design\nBuild\n\nHandover',
            enquiry_type='web_project',
            enquiry_url='https://example.com/enquiry', **self.pub)
        self.service.related_projects.set([self.public_project, self.private_project])
        # A service's technologies are skills; a draft skill is not shown.
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Stack', slug='stack', **self.pub)
        self.service.skills.set([
            Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Django', slug='django', position=0, **self.pub),
            Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Next.js', slug='nextjs', position=1, **self.pub),
            Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Hidden', slug='hidden', position=2, status='draft'),
        ])
        Service.objects.create(owner=self.owner, profile=self.profile, name='Draft service', slug='draft-service',
                               available=True, **{'status': 'draft'})

    def test_only_published_services_with_public_related_projects(self):
        response = self.client.get('/api/v1/public/services')
        self.assertEqual(response.status_code, 200)
        results = response.json()['results']
        self.assertEqual([item['slug'] for item in results], ['web-build'])
        item = results[0]
        self.assertEqual(item['summary'], 'Summary of the work.')
        self.assertEqual(item['deliverables'], ['Design', 'Build', 'Handover'])
        self.assertEqual(item['technologies'], ['Django', 'Next.js'])
        self.assertEqual(item['related_projects'], [{'title': 'Public case', 'slug': 'public-case', 'cover': None}])
        self.assertEqual(item['enquiry_type'], 'web_project')
        self.assertNotIn('Confidential', json.dumps(response.json()))

    def test_admin_refuses_related_projects_from_another_profile(self):
        other = _profile(self.owner, slug='other')
        foreign = Project.objects.create(profile=other, owner=self.owner, slug='foreign', title='Foreign',
                                         role='Dev', **self.pub)
        from core.authentication import issue_token as _token
        session = AdminSession.objects.create(user=self.owner, expires_at=timezone.now() + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + _token(session, 'access')}
        payload = {'profile': self.profile.pk, 'name': 'Mixed', 'slug': 'mixed', 'available': False,
                   'related_projects': [foreign.pk], 'enquiry_type': 'other', 'status': 'draft', 'publish_at': None}
        response = APIClient().post('/api/v1/admin/editorial/services', payload, format='json', **headers)
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Service.objects.filter(slug='mixed').exists())


@override_settings(ALLOWED_HOSTS=['testserver'], RESEND_API_KEY='fixture-key', DEFAULT_FROM_EMAIL='sender@example.com',
                   CONTACT_RECEIVER_EMAIL='recipient@example.com')
class ContactEnquiryTypeTests(TestCase):
    def setUp(self):
        cache.clear()
        self.data = {'submission_key': str(uuid.uuid4()), 'name': 'Fixture sender', 'email': 'visitor@example.com',
                     'subject': 'Fixture subject', 'message': 'Illustrative fixture message.', 'consent': True, 'website': ''}

    def submit(self, data):
        return self.client.post('/api/v1/public/contact', data, content_type='application/json')

    @patch('core.contact_views.urllib.request.urlopen')
    def test_enquiry_type_is_stored_and_sets_the_email_subject(self, send):
        send.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture-delivery"}')
        self.assertEqual(self.submit({**self.data, 'enquiry_type': 'mobile_app'}).status_code, 202)
        self.assertEqual(ContactMessage.objects.get().enquiry_type, 'mobile_app')
        request = send.call_args.args[0]
        self.assertEqual(json.loads(request.data)['subject'], '[Mobile app] New enquiry from Fixture sender')

    @patch('core.contact_views.urllib.request.urlopen')
    def test_missing_enquiry_type_defaults_to_other(self, send):
        send.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture-delivery"}')
        self.assertEqual(self.submit(self.data).status_code, 202)
        self.assertEqual(ContactMessage.objects.get().enquiry_type, 'other')
        self.assertIn('[Other] New enquiry from', json.loads(send.call_args.args[0].data)['subject'])

    @patch('core.contact_views.urllib.request.urlopen')
    def test_unknown_enquiry_type_is_rejected(self, send):
        self.assertEqual(self.submit({**self.data, 'enquiry_type': 'spam'}).status_code, 400)
        self.assertFalse(ContactMessage.objects.exists())
        send.assert_not_called()


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class NavigationKeyTests(TestCase):
    """Site navigation keys: only published content adds a key; retired keys never appear."""

    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='nav-owner', password='fixture')
        self.profile = _profile(self.owner, slug='nav')
        self.pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}

    def navigation(self):
        return self.client.get('/api/v1/public/site-settings/nav').json()['navigation']

    def test_empty_profile_shows_only_contact(self):
        self.assertEqual(self.navigation(), ['contact'])

    def test_keys_follow_published_content_only(self):
        Service.objects.create(owner=self.owner, profile=self.profile, name='Web', slug='web', available=True, **self.pub)
        Service.objects.create(owner=self.owner, profile=self.profile, name='Draft', slug='draft', available=True,
                               **{'status': 'draft'})
        Initiative.objects.create(owner=self.owner, profile=self.profile, title='Lab', slug='lab', **self.pub)
        nav = self.navigation()
        self.assertEqual(nav, ['services', 'initiatives', 'contact'])
        for retired in ('resume', 'teaching', 'speaking', 'media', 'influences', 'education', 'skills',
                        'certifications', 'writing', 'portfolio', 'knowledge', 'profile'):
            self.assertNotIn(retired, nav)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PrivateIdentityTests(TestCase):
    """Private identity sections never reach the public about payload (the source of /about)."""

    def test_private_identity_section_is_not_in_the_public_payload(self):
        from core.models import IdentitySection
        owner = get_user_model().objects.create_superuser(username='identity-owner', password='fixture')
        profile = _profile(owner, slug='identity')
        pub = {'status': 'published', 'publish_at': timezone.now() - timedelta(days=1)}
        IdentitySection.objects.create(owner=owner, profile=profile, kind='chapter', slug='open', title='Public chapter',
                                       body='Public body', is_private=False, **pub)
        IdentitySection.objects.create(owner=owner, profile=profile, kind='chapter', slug='closed', title='PRIVATE CHAPTER',
                                       body='SECRET BODY', is_private=True, **pub)
        response = self.client.get('/api/v1/public/identity/identity')
        self.assertEqual(response.status_code, 200)
        text = response.content.decode()
        self.assertIn('Public chapter', text)
        self.assertNotIn('PRIVATE CHAPTER', text)
        self.assertNotIn('SECRET BODY', text)
