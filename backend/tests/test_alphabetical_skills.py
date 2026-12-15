"""Skills and skill groups (categories) are listed alphabetically, ignoring case, everywhere."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import AdminSession, Project, Service, SiteSettings, Skill, SkillGroup


@override_settings(ALLOWED_HOSTS=['testserver'])
class AlphabeticalSkillTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='pw')
        now = timezone.now()
        self.pub = {'status': 'published', 'publish_at': now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='profile', display_name='P', **self.pub)
        SiteSettings.objects.get_or_create(profile=self.profile)
        # Created in non-alphabetical order, with positions that would give another order.
        self.groups = [SkillGroup.objects.create(owner=self.owner, profile=self.profile, name=name, slug=name.lower(), position=pos, **self.pub)
                       for pos, name in enumerate(['web', 'Cloud', 'Backend'])]
        self.skills = [Skill.objects.create(owner=self.owner, profile=self.profile, group=self.groups[2], name=name, slug=name.lower(),
                                            position=pos, **self.pub) for pos, name in enumerate(['Redis', 'django', 'Celery'])]
        session = AdminSession.objects.create(user=self.owner, expires_at=now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET, 'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def test_admin_lists_are_alphabetical(self):
        groups = self.client.get(f'/api/v1/admin/career/skill-groups?profile={self.profile.pk}', **self.headers).json()['results']
        skills = self.client.get(f'/api/v1/admin/career/skills?profile={self.profile.pk}', **self.headers).json()['results']
        self.assertEqual([item['name'] for item in groups], ['Backend', 'Cloud', 'web'])
        self.assertEqual([item['name'] for item in skills], ['Celery', 'django', 'Redis'])

    def test_public_lists_are_alphabetical(self):
        career = self.client.get(f'/api/v1/public/career/{self.profile.slug}').json()
        self.assertEqual([group['name'] for group in career['skill_groups']], ['Backend', 'Cloud', 'web'])
        self.assertEqual([skill['name'] for skill in career['skill_groups'][0]['skills']], ['Celery', 'django', 'Redis'])

        project = Project.objects.create(owner=self.owner, profile=self.profile, title='Case', slug='case', role='Dev', **self.pub)
        project.skills.set(self.skills)
        project.categories.set(self.groups)
        portfolio = self.client.get('/api/v1/public/portfolio').json()
        case = portfolio['projects'][0]
        self.assertEqual(case['categories'], ['Backend', 'Cloud', 'web'])
        self.assertEqual([item['name'] for item in case['technologies']], ['Celery', 'django', 'Redis'])
        self.assertEqual(portfolio['categories'], ['Backend', 'Cloud', 'web'])
        self.assertEqual([item['name'] for item in portfolio['technologies']], ['Celery', 'django', 'Redis'])

        service = Service.objects.create(owner=self.owner, profile=self.profile, name='Build', slug='build', **self.pub)
        service.skills.set(self.skills)
        result = self.client.get('/api/v1/public/services').json()['results'][0]
        self.assertEqual(result['technologies'], ['Celery', 'django', 'Redis'])
