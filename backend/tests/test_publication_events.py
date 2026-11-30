from datetime import timedelta
from io import StringIO

from django.contrib.auth import get_user_model
from django.db import transaction
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from core.models import Project, PublicationInvalidationEvent, SiteProfile


class PublicationEventTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_user(username='publication-event-fixture')

    def test_direct_save_and_slug_change(self):
        profile = SiteProfile.objects.create(owner=self.owner, slug='draft', display_name='Private fixture')
        self.assertFalse(PublicationInvalidationEvent.objects.exists())

        profile.status = 'published'
        profile.approved = True
        profile.publish_at = timezone.now() - timedelta(minutes=1)
        profile.save()
        event = PublicationInvalidationEvent.objects.get()
        self.assertEqual(event.content_type, 'siteprofile')
        self.assertEqual(event.current_slug, 'draft')
        self.assertNotIn('Private fixture', str(event.categories))
        profile.slug = 'renamed'
        profile.revision += 1
        profile.save()
        event = PublicationInvalidationEvent.objects.order_by('-created_at').first()
        self.assertEqual((event.previous_slug, event.current_slug), ('draft', 'renamed'))
        profile.status = 'archived'
        profile.save()
        event = PublicationInvalidationEvent.objects.order_by('-created_at').first()
        self.assertEqual((event.previous_slug, event.current_slug), ('renamed', ''))

    def test_confidential_project_does_not_emit_event_and_status_is_aggregate(self):
        profile = SiteProfile.objects.create(owner=self.owner, slug='fixture', display_name='Fixture')
        Project.objects.create(owner=self.owner, profile=profile, slug='private-project', title='Private title',
                               category='Fixture', role='Fixture', is_confidential=True, status='published',
                               approved=True, publish_at=timezone.now())
        self.assertFalse(PublicationInvalidationEvent.objects.exists())
        output = StringIO()
        call_command('publication_event_status', stdout=output)
        self.assertIn('pending=0', output.getvalue())
        self.assertNotIn('Private title', output.getvalue())

    def test_rollback_discards_mutation_and_event(self):
        profile = SiteProfile.objects.create(owner=self.owner, slug='fixture', display_name='Fixture')
        with self.assertRaises(RuntimeError):
            with transaction.atomic():
                profile.status = 'published'
                profile.approved = True
                profile.publish_at = timezone.now()
                profile.save()
                raise RuntimeError('rollback fixture')
        profile.refresh_from_db()
        self.assertEqual(profile.status, 'draft')
        self.assertFalse(PublicationInvalidationEvent.objects.exists())
