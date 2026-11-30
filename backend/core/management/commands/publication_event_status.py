"""Local operator summary without content, slugs or credentials."""
from django.core.management.base import BaseCommand
from django.db.models import Count, Min
from django.utils import timezone

from core.models import PublicationInvalidationEvent


class Command(BaseCommand):
    help = 'Report aggregate publication invalidation event states.'

    def handle(self, *args, **options):
        counts = {row['status']: row['total'] for row in PublicationInvalidationEvent.objects.values('status').annotate(total=Count('pk'))}
        for state in ('pending', 'processing', 'completed', 'failed'):
            self.stdout.write(f'{state}={counts.get(state, 0)}')
        oldest = PublicationInvalidationEvent.objects.filter(status='pending').aggregate(value=Min('created_at'))['value']
        age = max(0, int((timezone.now() - oldest).total_seconds())) if oldest else 0
        self.stdout.write(f'oldest_pending_seconds={age}')
