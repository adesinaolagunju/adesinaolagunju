"""Produce a metadata-only review manifest for explicitly supplied credential records."""
import json

from django.core.management.base import BaseCommand, CommandError
from django.utils.text import slugify


class Command(BaseCommand):
    help = 'Dry-run a source-mapped credential review manifest without writing to the database.'

    def add_arguments(self, parser):
        parser.add_argument('--file', required=True, help='Explicit UTF-8 JSON list of credential candidates.')
        parser.add_argument('--source-ref', required=True, help='Short owner-supplied source reference, not private content.')

    def handle(self, *args, **options):
        source = options['source_ref'].strip()
        if not source or len(source) > 120 or any(ord(c) < 32 for c in source):
            raise CommandError('Source reference must contain 1–120 printable characters.')
        try:
            with open(options['file'], encoding='utf-8') as handle:
                entries = json.load(handle)
        except (OSError, UnicodeError, json.JSONDecodeError):
            raise CommandError('Unable to read a UTF-8 JSON list.') from None
        if not isinstance(entries, list) or len(entries) > 500:
            raise CommandError('Expected a JSON list of at most 500 candidates.')
        seen = set()
        manifest = []
        for index, entry in enumerate(entries, 1):
            if not isinstance(entry, dict):
                raise CommandError(f'Candidate {index} must be an object.')
            title = entry.get('title')
            slug = entry.get('slug')
            if not isinstance(title, str) or not title.strip() or len(title.strip()) > 200:
                raise CommandError(f'Candidate {index} needs a title of at most 200 characters.')
            if slug is None:
                slug = slugify(title)
            if not isinstance(slug, str) or not slug or len(slug) > 120 or not slug.replace('-', '').replace('_', '').isalnum():
                raise CommandError(f'Candidate {index} has an invalid identifier.')
            warnings = []
            if slug in seen:
                warnings.append('duplicate identifier in source')
            seen.add(slug)
            if not entry.get('issuer') and not entry.get('issuer_name'):
                warnings.append('issuer requires review')
            if not entry.get('issued'):
                warnings.append('issue date requires review')
            warnings.append('requires owner approval; not imported')
            manifest.append({'source_ref': source, 'kind': 'credential', 'stable_identifier': slug,
                             'source_index': index, 'warnings': warnings})
        self.stdout.write(json.dumps({'dry_run': True, 'candidates': manifest}, ensure_ascii=True, sort_keys=True))
