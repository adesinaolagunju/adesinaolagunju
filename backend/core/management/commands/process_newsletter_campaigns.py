import time
from collections import Counter

from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q
from django.utils import timezone

from core.models import NewsletterDelivery
from core.newsletter_campaigns import (campaign_configured, claim_one, process_claim, recover_expired,
                                       recover_expired_tests)


class Command(BaseCommand):
    help = 'Process a bounded newsletter batch; no addresses or message contents are logged.'

    def add_arguments(self, parser):
        parser.add_argument('--batch-size', type=int, default=25)
        parser.add_argument('--max-batches', type=int, default=4)
        parser.add_argument('--max-seconds', type=int, default=60)
        parser.add_argument('--campaign-id', type=int)
        parser.add_argument('--dry-run', action='store_true')

    def handle(self, *args, **options):
        size, batches, limit = options['batch_size'], options['max_batches'], options['max_seconds']
        if not 1 <= size <= 100 or not 1 <= batches <= 20 or not 1 <= limit <= 300:
            raise CommandError('batch-size 1-100, max-batches 1-20 and max-seconds 1-300 are required.')
        query = NewsletterDelivery.objects.filter(
            state__in=['pending', 'retry_scheduled']).filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=timezone.now()))
        if options['campaign_id']:
            query = query.filter(campaign_id=options['campaign_id'])
        if options['dry_run']:
            self.stdout.write(f'dry_run=true pending={query.count()} limit={size * batches}')
            return
        if not campaign_configured():
            raise CommandError('Newsletter campaign delivery is disabled or not configured.')
        stats = Counter()
        stats['expired_uncertain'] = recover_expired()
        stats['expired_test_uncertain'] = recover_expired_tests()
        deadline = time.monotonic() + limit
        for _ in range(size * batches):
            if time.monotonic() >= deadline:
                stats['time_limit'] += 1
                break
            claim = claim_one(options['campaign_id'])
            if not claim:
                break
            stats[process_claim(*claim)] += 1
        self.stdout.write(' '.join(f'{key}={value}' for key, value in sorted(stats.items())))
