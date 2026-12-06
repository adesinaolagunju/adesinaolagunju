from datetime import timedelta
from tests.helpers import publish_site_settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from core.content_services import create_profile
from core.models import (Article, Category, GalleryEntry, IdentitySection, Initiative, MediaAsset, MediaUsage, Programme, Project,
                         Service, SiteSettings)


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class HomeTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='home-owner', password='fixture')
        self.now = timezone.now()
        self.pub = {'status': 'published', 'approved': True, 'publish_at': self.now - timedelta(days=1)}
        self.profile = create_profile(actor=self.owner, slug='home', display_name='Fixture profile', headline='Fixture headline',
                                      bio='Approved fixture biography', **self.pub)
        self.site = publish_site_settings(owner=self.owner, profile=self.profile, **self.pub)

    def test_missing_and_parent_visibility(self):
        response = self.client.get('/api/v1/public/homepage')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['projects'], [])
        self.assertIsNone(response.json()['portrait'])
        self.site.status = 'draft'
        self.site.save()
        self.assertEqual(self.client.get('/api/v1/public/homepage').status_code, 404)

    def test_bounded_home_and_private_content(self):
        asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'a' * 32,
            width=300, height=400, format='png', size=100, alt='Fixture portrait', visibility='public',
            checksum='a' * 64, upload_status='ready', focal_x=.3, focal_y=.7)
        MediaUsage.objects.create(asset=asset, content_type='core.siteprofile', object_id=self.profile.pk, role='portrait')
        for i in range(8):
            Project.objects.create(owner=self.owner, profile=self.profile, title=f'Project {i}', slug=f'project-{i}',
                                   category='Fixture', role='Fixture', featured=True, **self.pub)
        Project.objects.create(owner=self.owner, profile=self.profile, title='SECRET PROJECT', slug='private',
                               category='Fixture', role='Fixture', featured=True, is_confidential=True, **self.pub)
        category = Category.objects.create(owner=self.owner, profile=self.profile, name='Fixture', slug='fixture', **self.pub)
        Article.objects.create(owner=self.owner, profile=self.profile, author=self.owner, category=category,
                               title='PUBLIC ARTICLE', slug='public', featured=True, **self.pub)
        Article.objects.create(owner=self.owner, profile=self.profile, author=self.owner, category=category,
                               title='DRAFT ARTICLE', slug='draft', featured=True)
        Initiative.objects.create(owner=self.owner, profile=self.profile, title='PUBLIC INITIATIVE', slug='public', **self.pub)
        Initiative.objects.create(owner=self.owner, profile=self.profile, title='DRAFT INITIATIVE', slug='draft')
        Programme.objects.create(owner=self.owner, profile=self.profile, title='PUBLIC PROGRAMME', slug='programme', **self.pub)
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=asset, title='PUBLIC PHOTO', slug='photo',
                                    alt='Fixture', consent=True, featured=True, **self.pub)
        GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=asset, title='PRIVATE PHOTO', slug='private',
                                    alt='Fixture', consent=False, featured=True, **self.pub)
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='philosophy', slug='private',
                                       title='PRIVATE PHILOSOPHY', body='SECRET BODY', is_private=True, **self.pub)
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='philosophy', slug='public',
                                       title='Public philosophy', body='Public thought', is_private=False, **self.pub)
        Service.objects.create(owner=self.owner, profile=self.profile, name='Fixture service', slug='service',
                               available=True, enquiry_url='https://example.com/enquiry', **self.pub)
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/v1/public/homepage')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertLessEqual(len(queries), 14)
        data = response.json()
        self.assertEqual(len(data['projects']), 3)
        self.assertEqual(data['portrait']['focal_x'], .3)
        self.assertEqual(data['enquiry_url'], 'https://example.com/enquiry')
        self.assertEqual([item['title'] for item in data['articles']], ['PUBLIC ARTICLE'])
        for text in ('SECRET PROJECT', 'DRAFT INITIATIVE', 'DRAFT ARTICLE', 'PRIVATE PHOTO', 'SECRET BODY'):
            self.assertNotIn(text, str(data))
        self.assertEqual(data['philosophy']['body'], 'Public thought')
