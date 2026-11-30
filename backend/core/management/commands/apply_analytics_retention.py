"""Explicit, bounded cleanup of aggregate analytics and sanitized admin audit rows."""
from django.core.management.base import BaseCommand

from core.analytics import apply_retention


class Command(BaseCommand):
    help = 'Delete expired aggregate analytics and audit records. Nothing is deleted without --apply.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Count eligible rows without deleting.')
        parser.add_argument('--apply', action='store_true', help='Delete up to --batch-size rows from each table.')
        parser.add_argument('--batch-size', type=int, default=1000, help='Maximum rows deleted per table (1–5000).')

    def handle(self, *args, **options):
        if options['dry_run'] == bool(options['apply']):
            raise SystemExit('Choose exactly one of --dry-run or --apply.')
        result = apply_retention(dry_run=options['dry_run'], batch_size=options['batch_size'])
        for key in sorted(result):
            self.stdout.write(f'{key}={result[key]}')
