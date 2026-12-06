from datetime import timedelta
from tests.helpers import publish_site_settings
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from core.models import Article, Category, Credential, Education, Project, SiteProfile, SiteSettings, SocialLink


class StructuredIdentityTests(TestCase):
    def test_public_only_and_approved_settings(self):
        owner = get_user_model().objects.create_user(username='seo-fixture')
        public = {'owner': owner, 'status': 'published', 'approved': True,
                  'publish_at': timezone.now() - timedelta(days=1)}
        profile = SiteProfile.objects.create(slug='seo', display_name='Fixture', bio='Public bio', **public)
        path = '/api/v1/public/structured-identity/seo'
        self.assertEqual(self.client.get(path).status_code, 404)
        settings = publish_site_settings(profile=profile, **public)
        SocialLink.objects.create(profile=profile, slug='public', label='Public',
                                  url='https://example.org/profile', **public)
        SocialLink.objects.create(profile=profile, slug='draft', label='Secret',
                                  url='https://example.org/secret', owner=owner)
        Education.objects.create(profile=profile, slug='school', degree='Degree', organization_name='Public school',
                                 **public)
        Credential.objects.create(profile=profile, slug='credential', title='Public credential',
                                  issued_precision='year', issued_year=2020, **public)
        Credential.objects.create(profile=profile, slug='private', title='Private credential', owner=owner,
                                  issued_precision='year', issued_year=2020)
        category = Category.objects.create(profile=profile, slug='general', name='General', **public)
        Article.objects.create(profile=profile, category=category, author=owner, slug='article',
                               title='Public article', **public)
        Article.objects.create(profile=profile, category=category, author=owner, slug='noindex',
                               title='Noindex article', noindex=True, **public)
        Project.objects.create(profile=profile, slug='private-project', title='Secret project',
                               category='code', role='author', is_confidential=True, **public)
        result = self.client.get(path)
        self.assertEqual(result.status_code, 200)
        data = result.json()
        self.assertEqual(data['education'], [{'name': 'Public school'}])
        self.assertEqual(data['same_as'], ['https://example.org/profile'])
        self.assertEqual([x['title'] for x in data['works']], ['Public article'])
        self.assertNotIn('Private credential', str(data))
        self.assertNotIn('Secret project', str(data))
        settings.show_social_links = False
        settings.save()
        self.assertEqual(self.client.get(path).json()['same_as'], [])

    def test_project_classification_is_public_and_defaults_safely(self):
        from core.portfolio_serializers import AdminProjectSerializer, PublicProjectDetailSerializer
        owner = get_user_model().objects.create_user(username='project-fixture')
        public = {'owner': owner, 'status': 'published', 'approved': True,
                  'publish_at': timezone.now() - timedelta(days=1)}
        profile = SiteProfile.objects.create(slug='project-fixture', display_name='Fixture', **public)
        project = Project.objects.create(profile=profile, slug='old', title='Legacy', category='Work',
                                         role='Contributor', **public)
        self.assertEqual(project.classification, 'creative_work')
        serializer = AdminProjectSerializer(project, data={'classification': 'software',
                                            'application_category': 'Productivity', 'operating_system': 'Linux'},
                                            partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        project = serializer.save()
        data = PublicProjectDetailSerializer(project).data
        self.assertEqual(data['classification'], 'software')
        self.assertEqual(data['operating_system'], 'Linux')
        bad = AdminProjectSerializer(project, data={'classification': 'invalid'}, partial=True)
        self.assertFalse(bad.is_valid())
