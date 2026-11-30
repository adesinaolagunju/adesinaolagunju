"""Manually apply configured newsletter retention policies.

Dry run is the default. Destructive cleanup requires an explicit --apply flag;
no scheduler, request handler or development process calls this command.
"""
from django.core.management.base import BaseCommand, CommandError

from core.newsletter_retention import CATEGORIES, run


class Command(BaseCommand):
    help = 'Preview or explicitly apply bounded newsletter retention cleanup.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Only count eligible rows (default).')
        parser.add_argument('--apply', action='store_true', help='Actually delete eligible rows.')
        parser.add_argument('--batch-size', type=int, default=500)
        parser.add_argument('--max-seconds', type=int, default=30)

    def handle(self, *args, **options):
        if options['apply'] and options['dry_run']:
            raise CommandError('Choose either --dry-run or --apply, not both.')
        if not 1 <= options['batch_size'] <= 1000:
            raise CommandError('--batch-size must be between 1 and 1000.')
        if not 1 <= options['max_seconds'] <= 300:
            raise CommandError('--max-seconds must be between 1 and 300.')
        apply = options['apply']
        results = run(apply=apply, batch_size=options['batch_size'], max_seconds=options['max_seconds'])
        self.stdout.write(f'dry_run={"false" if apply else "true"} batch_size={options["batch_size"]} '
                          f'max_seconds={options["max_seconds"]}')
        for name in CATEGORIES:
            self.stdout.write(f'{name}={results[name]}')
