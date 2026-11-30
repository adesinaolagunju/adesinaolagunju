from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from core.models import ContentAudit, IdentitySection, SiteProfile


class BiographyReviewImportTests(TestCase):
    def test_dry_run_then_idempotent_private_import(self):
        owner = get_user_model().objects.create_superuser(username='review-owner', password='fixture')
        profile = SiteProfile.objects.create(owner=owner, slug='review-profile', display_name='Fixture')
        args = {'profile': profile.pk, 'owner': owner.username, 'stdout': StringIO()}
        call_command('import_biography_review', **args)
        call_command('import_biography_review', **args)
        self.assertEqual(IdentitySection.objects.count(), 0)
        call_command('import_biography_review', force=True, **args)
        item = IdentitySection.objects.get()
        self.assertEqual((item.status, item.approved, item.is_private, item.body), ('draft', False, True, ''))
        self.assertIn('2013', item.source_note)
        item.title = 'Owner edited title'
        item.save()
        call_command('import_biography_review', force=True, **args)
        item.refresh_from_db()
        self.assertEqual(item.title, 'Owner edited title')
        self.assertEqual(IdentitySection.objects.count(), 1)
        self.assertEqual(ContentAudit.objects.filter(entity_type='identitysection', entity_id=item.pk).count(), 1)
        self.assertFalse(IdentitySection.public.filter(pk=item.pk).exists())
