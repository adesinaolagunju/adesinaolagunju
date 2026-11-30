import json
import re

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from core.models import MediaAsset

PREFIX = 'personal-brand/media/'
PUBLIC_ID = re.compile(r'^personal-brand/media/[a-f0-9]{32}$')


class Command(BaseCommand):
    help = ('Read-only media reconciliation; reports database and provider drift without '
            'deleting, uploading, or changing any record.')

    def add_arguments(self, parser):
        parser.add_argument('--check-provider', action='store_true',
                            help='Also list Cloudinary assets under the managed prefix (read-only).')
        parser.add_argument('--json', action='store_true', help='Emit a single JSON report.')
        parser.add_argument('--limit', type=int, default=500, help='Maximum provider assets per delivery type (1-1000).')

    def handle(self, *args, **options):
        limit = options['limit']
        if not 1 <= limit <= 1000:
            raise CommandError('--limit must be between 1 and 1000.')
        assets = list(MediaAsset.objects.order_by('pk'))
        known = {asset.public_id for asset in assets}
        report = {
            'database_assets': len(assets),
            'invalid_public_ids': [asset.pk for asset in assets if not PUBLIC_ID.fullmatch(asset.public_id)],
            'orphan_ready_assets': [asset.pk for asset in assets
                                    if asset.upload_status == 'ready' and not asset.usages.exists()],
            'used_unready_assets': [asset.pk for asset in assets
                                    if asset.upload_status != 'ready' and asset.usages.exists()],
            'public_delivery_mismatch': [asset.pk for asset in assets
                                         if asset.visibility == 'public' and asset.upload_status == 'ready'
                                         and asset.format not in ('jpg', 'png', 'webp')],
            'provider_checked': False,
            'missing_from_provider': [],
            'unregistered_provider_assets': [],
            'provider_incomplete': False,
        }
        if options['check_provider']:
            report.update(self._provider_report(known, limit))
        if options['json']:
            self.stdout.write(json.dumps(report, sort_keys=True))
            return
        for key, value in report.items():
            self.stdout.write(f'{key}={json.dumps(value, sort_keys=True)}')
        self.stdout.write('Read-only reconciliation; no database or provider operations performed.')

    def _provider_report(self, known, limit):
        if not (settings.CLOUDINARY_CLOUD_NAME and settings.CLOUDINARY_API_KEY and settings.CLOUDINARY_API_SECRET):
            raise CommandError('Provider reconciliation requires Cloudinary configuration.')
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', settings.CLOUDINARY_CLOUD_NAME):
            raise CommandError('Cloudinary cloud name is invalid.')
        import cloudinary.api

        config = {'cloud_name': settings.CLOUDINARY_CLOUD_NAME, 'api_key': settings.CLOUDINARY_API_KEY,
                  'api_secret': settings.CLOUDINARY_API_SECRET, 'timeout': 15}
        found = set()
        incomplete = False
        for delivery_type in ('upload', 'authenticated'):
            result = cloudinary.api.resources(type=delivery_type, prefix=PREFIX, max_results=limit, **config)
            resources = result.get('resources', [])
            if not isinstance(resources, list) or len(resources) == limit:
                incomplete = True
            found.update(item['public_id'] for item in resources if isinstance(item, dict) and 'public_id' in item)
        ready = set(MediaAsset.objects.filter(upload_status='ready').values_list('public_id', flat=True))
        return {
            'provider_checked': True,
            'missing_from_provider': sorted(ready - found),
            'unregistered_provider_assets': sorted(found - known),
            'provider_incomplete': incomplete,
        }
