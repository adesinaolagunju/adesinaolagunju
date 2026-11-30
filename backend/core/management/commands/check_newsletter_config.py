"""Report newsletter configuration problems without printing any setting values."""
from django.core.management.base import BaseCommand

from core.newsletter_config import config_errors


class Command(BaseCommand):
    help = 'Validate newsletter privacy/sender/provider configuration with privacy-safe output.'

    def add_arguments(self, parser):
        parser.add_argument('--strict', action='store_true', help='Exit non-zero when incomplete.')

    def handle(self, *args, **options):
        errors = config_errors()
        if errors:
            self.stdout.write('newsletter_config=incomplete')
            for error in errors:
                self.stdout.write(f'- {error}')
            if options['strict']:
                self.stderr.write('Newsletter configuration is incomplete.')
                raise SystemExit(1)
        else:
            self.stdout.write('newsletter_config=valid')
