from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import (AdminSession, Album, Article, CareerOrganization, Category, ContentAudit, Education,
                         GalleryEntry, IdentitySection, Influence, Initiative, MediaAsset,
                         MediaUsage, Programme, Project, SiteSettings, SocialLink, Skill, SkillGroup, Tag)


@override_settings(ALLOWED_HOSTS=['testserver'])
class PermanentDeleteTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = get_user_model().objects.create_superuser(username='delete-owner', password='test-password')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='delete-profile', display_name='Delete profile',
                                      status='published', publish_at=self.now - timedelta(days=1))
        site_settings = SiteSettings.objects.get(profile=self.profile)
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}

    def delete(self, path, item, **extra):
        return self.client.delete(path, {'expected_revision': item.revision, **extra}, format='json', **self.headers)

    def section(self, slug='section'):
        return IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='chapter', slug=slug,
                                              title='Section', body='Body', status='published',
                                              publish_at=self.now - timedelta(minutes=1))

    def test_archive_is_default_and_permanent_delete_requires_confirmation_and_revision(self):
        archived = self.section('archive-me')
        response = self.delete(f'/api/v1/admin/identity/{archived.pk}', archived)
        self.assertEqual(response.status_code, 204)
        archived.refresh_from_db()
        self.assertEqual(archived.status, 'archived')

        item = self.section('delete-me')
        missing_confirmation = self.delete(f'/api/v1/admin/identity/{item.pk}', item, permanent=True)
        self.assertEqual(missing_confirmation.status_code, 400)
        self.assertTrue(IdentitySection.objects.filter(pk=item.pk).exists())

        stale = self.delete(f'/api/v1/admin/identity/{item.pk}', item, permanent=True, confirm=True,
                            expected_revision=item.revision + 1)
        self.assertEqual(stale.status_code, 409)
        self.assertTrue(IdentitySection.objects.filter(pk=item.pk).exists())

        response = self.delete(f'/api/v1/admin/identity/{item.pk}', item, permanent=True, confirm=True)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(IdentitySection.objects.filter(pk=item.pk).exists())
        self.assertTrue(ContentAudit.objects.filter(entity_type='identitysection', entity_id=item.pk,
                                                    event='deleted').exists())

    def test_career_organization_protected_until_education_is_removed(self):
        organization = CareerOrganization.objects.create(owner=self.owner, profile=self.profile, name='Employer',
                                                         slug='employer')
        education = Education.objects.create(owner=self.owner, profile=self.profile, organization=organization,
                                             slug='school', degree='Degree')
        blocked = self.delete(f'/api/v1/admin/career/organizations/{organization.pk}', organization,
                              permanent=True, confirm=True)
        self.assertEqual(blocked.status_code, 409)
        self.assertEqual(blocked.json()['error']['code'], 'delete_blocked')
        self.assertTrue(CareerOrganization.objects.filter(pk=organization.pk).exists())

        self.assertEqual(self.delete(f'/api/v1/admin/career/education/{education.pk}', education,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertEqual(self.delete(f'/api/v1/admin/career/organizations/{organization.pk}', organization,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertFalse(CareerOrganization.objects.filter(pk=organization.pk).exists())

    def test_portfolio_project_and_its_technology_skill_can_be_deleted_permanently(self):
        group = SkillGroup.objects.create(owner=self.owner, profile=self.profile, name='Stack', slug='stack')
        technology = Skill.objects.create(owner=self.owner, profile=self.profile, group=group, name='Framework',
                                          slug='framework')
        project = Project.objects.create(owner=self.owner, profile=self.profile, title='Case study', slug='case-study',
                                         role='Builder')
        project.skills.add(technology)
        # A skill used by a case study can still be deleted; the case study simply loses it.
        other = Project.objects.create(owner=self.owner, profile=self.profile, title='Other', slug='other',
                                       role='Builder')
        other.skills.add(technology)
        self.assertEqual(self.delete(f'/api/v1/admin/portfolio/projects/{project.pk}', project,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertFalse(Project.objects.filter(pk=project.pk).exists())
        self.assertEqual(self.delete(f'/api/v1/admin/career/skills/{technology.pk}', technology,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertFalse(Skill.objects.filter(pk=technology.pk).exists())
        self.assertEqual(list(other.skills.all()), [])

    def test_writing_category_is_protected_and_cover_usage_is_cleaned(self):
        category = Category.objects.create(owner=self.owner, profile=self.profile, name='Category', slug='category')
        tag = Tag.objects.create(owner=self.owner, profile=self.profile, name='Tag', slug='tag')
        asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'w' * 32,
                                          width=10, height=10, format='png', size=100, alt='Cover',
                                          visibility='public', checksum='w' * 64, upload_status='ready')
        article = Article.objects.create(owner=self.owner, profile=self.profile, category=category,
                                         title='Article', slug='article', author=self.owner, cover=asset)
        article.tags.add(tag)
        MediaUsage.objects.create(asset=asset, content_type='core.article', object_id=article.pk, role='cover')

        blocked = self.delete(f'/api/v1/admin/writing/categories/{category.pk}', category,
                              permanent=True, confirm=True)
        self.assertEqual(blocked.status_code, 409)
        self.assertEqual(blocked.json()['error']['code'], 'delete_blocked')

        self.assertEqual(self.delete(f'/api/v1/admin/writing/articles/{article.pk}', article,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertFalse(MediaUsage.objects.filter(content_type='core.article', object_id=article.pk).exists())
        self.assertTrue(MediaAsset.objects.filter(pk=asset.pk).exists())
        self.assertEqual(self.delete(f'/api/v1/admin/writing/categories/{category.pk}', category,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertEqual(self.delete(f'/api/v1/admin/writing/tags/{tag.pk}', tag,
                                     permanent=True, confirm=True).status_code, 204)

    def test_gallery_album_delete_keeps_its_entries_and_entry_delete_cleans_usage(self):
        album = Album.objects.create(owner=self.owner, profile=self.profile, name='Album', slug='album')
        asset = MediaAsset.objects.create(owner=self.owner, public_id='personal-brand/media/' + 'g' * 32,
                                          width=10, height=10, format='png', size=100, alt='Gallery',
                                          visibility='public', checksum='g' * 64, upload_status='ready')
        entry = GalleryEntry.objects.create(owner=self.owner, profile=self.profile, asset=asset, album=album,
                                            title='Entry', slug='entry', alt='Entry')
        MediaUsage.objects.create(asset=asset, content_type='core.galleryentry', object_id=entry.pk, role='image')

        # Deleting an album is a real delete: its photos stay in the gallery, without the album.
        response = self.delete(f'/api/v1/admin/gallery/albums/{album.pk}', album, permanent=True, confirm=True)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Album.objects.filter(pk=album.pk).exists())
        entry.refresh_from_db()
        self.assertIsNone(entry.album_id)

        self.assertEqual(self.delete(f'/api/v1/admin/gallery/entries/{entry.pk}', entry,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertFalse(MediaUsage.objects.filter(content_type='core.galleryentry', object_id=entry.pk).exists())
        self.assertTrue(MediaAsset.objects.filter(pk=asset.pk).exists())

    def test_gallery_taxonomy_archives_by_default_and_deletes_permanently(self):
        archived = Album.objects.create(owner=self.owner, profile=self.profile, name='Archived album', slug='archived')
        self.assertEqual(self.delete(f'/api/v1/admin/gallery/albums/{archived.pk}', archived).status_code, 204)
        archived.refresh_from_db()
        self.assertEqual(archived.status, 'archived')

        for model, kind in ((Album, 'albums'),):
            item = model.objects.create(owner=self.owner, profile=self.profile, name=kind, slug=kind)
            response = self.delete(f'/api/v1/admin/gallery/{kind}/{item.pk}', item, permanent=True, confirm=True)
            self.assertEqual(response.status_code, 204, response.content)
            self.assertFalse(model.objects.filter(pk=item.pk).exists())

    def test_professional_editorial_and_social_content_delete_permanently(self):
        initiative = Initiative.objects.create(owner=self.owner, profile=self.profile, title='Initiative',
                                               slug='initiative')
        programme = Programme.objects.create(owner=self.owner, profile=self.profile, title='Programme',
                                             slug='programme', initiative=initiative)
        blocked = self.delete(f'/api/v1/admin/professional/initiatives/{initiative.pk}', initiative,
                              permanent=True, confirm=True)
        self.assertEqual(blocked.status_code, 409)
        self.assertEqual(blocked.json()['error']['code'], 'delete_blocked')
        self.assertEqual(self.delete(f'/api/v1/admin/professional/programmes/{programme.pk}', programme,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertEqual(self.delete(f'/api/v1/admin/professional/initiatives/{initiative.pk}', initiative,
                                     permanent=True, confirm=True).status_code, 204)

        influence = Influence.objects.create(owner=self.owner, profile=self.profile, name='Author', slug='author')
        self.assertEqual(self.delete(f'/api/v1/admin/editorial/influences/{influence.pk}', influence,
                                     permanent=True, confirm=True).status_code, 204)

        link = SocialLink.objects.create(owner=self.owner, profile=self.profile, slug='link', label='Link',
                                         url='https://example.com/link')
        self.assertEqual(self.delete(f'/api/v1/admin/social-links/{link.pk}', link,
                                     permanent=True, confirm=True).status_code, 204)
        self.assertFalse(SocialLink.objects.filter(pk=link.pk).exists())
