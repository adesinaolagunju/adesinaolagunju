import json

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from core.career_services import CredentialImportError, import_credentials
from core.models import SiteProfile


class Command(BaseCommand):
    help = 'Import explicitly approved credential data as private drafts. Never publishes content.'

    def add_arguments(self, parser):
        parser.add_argument('--file', required=True, help='Path to a UTF-8 JSON file containing a list of credentials.')
        parser.add_argument('--profile', required=True, type=int, help='Numeric profile id.')
        parser.add_argument('--owner', required=True, help='Username of an active superuser.')
        parser.add_argument('--dry-run', action='store_true', help='Validate the file without creating records.')
        parser.add_argument('--force', action='store_true', help='Required to write records; protects against accidental imports.')

    def handle(self, *args, **options):
        profile = SiteProfile.objects.filter(pk=options['profile']).first()
        if not profile:
            raise CommandError('Profile not found.')
        try:
            owner = get_user_model().objects.get(username=options['owner'])
        except get_user_model().DoesNotExist:
            raise CommandError('Owner not found.') from None
        if not owner.is_active or not owner.is_superuser:
            raise CommandError('The owner must be an active superuser.')
        try:
            with open(options['file'], 'r', encoding='utf-8') as handle:
                entries = json.load(handle)
        except (OSError, UnicodeError, json.JSONDecodeError) as exc:
            raise CommandError('The credential file could not be read as UTF-8 JSON.') from exc

        dry_run = bool(options['dry_run'])
        if not dry_run and not options['force']:
            raise CommandError('Use --dry-run to validate, or --force to create draft credentials.')
        try:
            result = import_credentials(actor=owner, profile=profile, entries=entries, dry_run=dry_run)
        except CredentialImportError as exc:
            raise CommandError(str(exc)) from None

        mode = 'Dry run' if dry_run else 'Imported'
        self.stdout.write(f'{mode}: {result["created"]} credentials; skipped {result["skipped"]} duplicates.')
        if not dry_run:
            self.stdout.write('All imported credentials are private drafts; publish them explicitly in Studio.')
