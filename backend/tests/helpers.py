"""Shared test helpers.

``create_profile()`` already creates the profile's SiteSettings row (one per
profile). Tests must reuse that row rather than creating a second one, so this
helper fetches it (creating it only if a test built the profile some other way)
and applies the given field values.
"""
from core.models import SiteSettings


def publish_site_settings(*, profile, **fields):
    settings, _created = SiteSettings.objects.get_or_create(
        profile=profile, defaults={'owner': profile.owner})
    for name, value in fields.items():
        setattr(settings, name, value)
    settings.save()
    return settings
