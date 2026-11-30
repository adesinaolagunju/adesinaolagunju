"""Prepare the owner-provided early internet story as a private identity draft."""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import ContentAudit, IdentitySection, SiteProfile


class Command(BaseCommand):
    help = 'Prepare the owner-supplied Nokia biography story as a private review draft.'

    def add_arguments(self, parser):
        parser.add_argument('--profile', type=int, required=True)
        parser.add_argument('--owner', required=True)
        parser.add_argument('--force', action='store_true', help='Create the private draft; default is dry-run.')

    @transaction.atomic
    def handle(self, *args, **options):
        profile = SiteProfile.objects.select_for_update().filter(pk=options['profile']).first()
        if profile is None:
            raise CommandError('Profile not found.')
        actor = get_user_model().objects.filter(username=options['owner'], is_active=True, is_superuser=True).first()
        if actor is None:
            raise CommandError('Owner must be an active superuser.')
        slug = 'early-internet-nokia-2700'
        existing = IdentitySection.objects.filter(profile=profile, kind='chapter', slug=slug).exists()
        if existing:
            self.stdout.write('Existing identity section retained; no changes made.')
            return
        if not options['force']:
            self.stdout.write('Dry run: one private biography draft would be created; no changes made.')
            return
        item = IdentitySection(
            profile=profile, owner=actor, kind='chapter', slug=slug, title='Early internet access',
            body='', source_note=('Owner-provided story for review: mother’s Nokia 2700, 2011–2015; '
                                  'first Gmail in 2013. Confirm wording and dates before publication.'),
            is_private=True, status='draft', approved=False, publish_at=None,
        )
        item.full_clean()
        item.save()
        ContentAudit.objects.create(actor=actor, profile=profile, event='created',
                                    entity_type='identitysection', entity_id=item.pk, revision=item.revision)
        self.stdout.write('Created one private biography review draft; not published.')
