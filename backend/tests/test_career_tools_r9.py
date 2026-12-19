"""Phase R9 part 2: organisation merge and usage counts for the Experience screen."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import (AdminSession, CareerOrganization, ContentAudit, Credential, Education, Experience, Project, Skill,
                         SkillGroup)
from tests.helpers import publish_site_settings

MERGE = '/api/v1/admin/career/organizations/merge'
USAGE = '/api/v1/admin/career/usage'


@override_settings(ALLOWED_HOSTS=['testserver'])
class CareerToolsTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='tools-owner', password='pw')
        self.now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': self.now - timedelta(days=2)}
        self.profile = create_profile(actor=self.owner, slug='tools', display_name='Tools Owner', **self.pub)
        publish_site_settings(profile=self.profile, **self.pub)
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.client = APIClient()

    def org(self, name, slug, profile=None, **extra):
        return CareerOrganization.objects.create(owner=self.owner, profile=profile or self.profile, name=name, slug=slug, **extra)

    def job(self, org, role):
        return Experience.objects.create(owner=self.owner, profile=self.profile, organization=org, role=role,
                                         slug=role.lower().replace(' ', '-'), start_precision='year', start_year=2020, **self.pub)

    def merge(self, keep, *others, profile=None):
        return self.client.post(MERGE, {'profile': (profile or self.profile).pk, 'keep': {'id': keep.pk, 'revision': keep.revision},
                                        'merge': [{'id': item.pk, 'revision': item.revision} for item in others]},
                                format='json', **self.headers)

    def test_merge_moves_every_reference_keeps_one_and_deletes_the_others(self):
        keep = self.org('Acme Ltd', 'acme-ltd')
        dup = self.org('ACME Limited', 'acme-limited', website='https://acme.example/', **self.pub)
        dup2 = self.org('Acme', 'acme', description='Makes things.')
        job_a, job_b = self.job(keep, 'Engineer'), self.job(dup, 'Lead engineer')
        school = Education.objects.create(owner=self.owner, profile=self.profile, organization=dup2, degree='BSc', slug='bsc')
        cert = Credential.objects.create(owner=self.owner, profile=self.profile, organization=dup, title='Cert', slug='cert')
        before = job_b.revision

        response = self.merge(keep, dup, dup2)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        data = response.json()
        self.assertEqual(data['moved'], {'experiences': 1, 'education': 1, 'credentials': 1})
        self.assertEqual(data['deleted'], 2)
        # The kept one was a draft, but a merged one was public: it is published so the jobs keep their name.
        self.assertTrue(data['published'])
        keep.refresh_from_db()
        self.assertEqual(keep.status, 'published')
        self.assertEqual(keep.website, 'https://acme.example/')
        self.assertEqual(keep.description, 'Makes things.')
        self.assertEqual(keep.name, 'Acme Ltd')
        self.assertFalse(CareerOrganization.objects.filter(pk__in=[dup.pk, dup2.pk]).exists())
        for item in (job_a, job_b, school, cert):
            item.refresh_from_db()
            self.assertEqual(item.organization_id, keep.pk)
        self.assertEqual(job_b.revision, before + 1)
        self.assertEqual(ContentAudit.objects.filter(event='merged-away').count(), 2)
        self.assertEqual(ContentAudit.objects.filter(event='merged', entity_id=keep.pk).count(), 1)

    def test_merge_checks_revisions_and_changes_nothing_on_conflict(self):
        keep, dup = self.org('Acme', 'acme'), self.org('Acme Inc', 'acme-inc')
        job = self.job(dup, 'Engineer')
        response = self.client.post(MERGE, {'profile': self.profile.pk, 'keep': {'id': keep.pk, 'revision': keep.revision},
                                            'merge': [{'id': dup.pk, 'revision': dup.revision + 5}]}, format='json', **self.headers)
        self.assertEqual(response.status_code, 409)
        job.refresh_from_db()
        self.assertEqual(job.organization_id, dup.pk)
        self.assertTrue(CareerOrganization.objects.filter(pk=dup.pk).exists())

    def test_merge_rejects_other_profiles_self_merges_and_duplicates(self):
        other = create_profile(actor=self.owner, slug='other', display_name='Other', **self.pub)
        keep, foreign = self.org('Acme', 'acme'), self.org('Acme', 'acme', profile=other)
        self.assertEqual(self.merge(keep, foreign).status_code, 400)
        self.assertEqual(self.merge(keep, keep).status_code, 400)
        dup = self.org('Acme 2', 'acme-2')
        self.assertEqual(self.merge(keep, dup, dup).status_code, 400)
        self.assertEqual(self.client.post(MERGE, {'profile': self.profile.pk, 'keep': {'id': keep.pk, 'revision': 1}, 'merge': []},
                                          format='json', **self.headers).status_code, 400)
        self.assertTrue(CareerOrganization.objects.filter(pk__in=[keep.pk, foreign.pk, dup.pk]).count() == 3)

    def test_usage_counts_organisations_and_skills(self):
        org = self.org('Acme', 'acme')
        self.job(org, 'Engineer'); self.job(org, 'Manager')
        Credential.objects.create(owner=self.owner, profile=self.profile, organization=org, title='Cert', slug='cert')
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Web', slug='web', **self.pub)
        used = Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Django', slug='django', **self.pub)
        Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Unused', slug='unused', **self.pub)
        Experience.objects.get(role='Engineer').skills.add(used)
        project = Project.objects.create(owner=self.owner, profile=self.profile, title='P', slug='p', role='Dev', summary='S')
        project.skills.add(used)
        response = self.client.get(USAGE, {'profile': self.profile.pk}, **self.headers)
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data['organizations'][str(org.pk)], {'experiences': 2, 'education': 0, 'credentials': 1})
        self.assertEqual(data['skills'], {str(used.pk): {'projects': 1, 'experiences': 1, 'credentials': 0, 'services': 0}})

    def test_both_need_a_session_and_a_valid_profile(self):
        self.assertIn(self.client.get(USAGE, {'profile': self.profile.pk}).status_code, (401, 403))
        self.assertIn(self.client.post(MERGE, {}, format='json').status_code, (401, 403))
        self.assertEqual(self.client.get(USAGE, {'profile': 'x'}, **self.headers).status_code, 400)
