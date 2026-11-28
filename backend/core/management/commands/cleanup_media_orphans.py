from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from core.media_services import MediaInUse, ProviderFailure, delete_media
from core.models import MediaAsset


class Command(BaseCommand):
    help = 'Dry-run old, unreferenced media cleanup; provider deletion requires explicit confirmation.'

    def add_arguments(self, parser):
        parser.add_argument('--older-than-days', type=int, default=30)
        parser.add_argument('--include-ready', action='store_true')
        parser.add_argument('--execute', action='store_true')
        parser.add_argument('--confirm', action='store_true')
        parser.add_argument('--actor-id', type=int)

    def handle(self, *args, **options):
        days = options['older_than_days']
        if days < 1:
            raise CommandError('older-than-days must be at least 1.')
        actor = None
        if options['execute']:
            if not options['confirm'] or not options['actor_id']:
                raise CommandError('Execution requires --confirm and an active superuser --actor-id.')
            actor = get_user_model().objects.filter(pk=options['actor_id'], is_active=True, is_superuser=True).first()
            if not actor:
                raise CommandError('An active superuser actor is required.')
        statuses = ['failed', 'pending'] + (['ready'] if options['include_ready'] else [])
        assets = MediaAsset.objects.filter(
            created_at__lt=timezone.now() - timedelta(days=days), upload_status__in=statuses,
            usages__isnull=True,
        ).order_by('pk').distinct()
        for asset in assets:
            if not options['execute']:
                self.stdout.write(f'candidate id={asset.pk} status={asset.upload_status}')
                continue
            try:
                delete_media(actor=actor, asset_id=asset.pk)
                self.stdout.write(f'deleted id={asset.pk}')
            except (ProviderFailure, MediaInUse, MediaAsset.DoesNotExist):
                self.stderr.write(f'skipped id={asset.pk}; unavailable or referenced')
        if not options['execute']:
            self.stdout.write('Dry run only; no provider operations performed.')
