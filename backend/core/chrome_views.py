"""Studio ▸ Site ▸ Header & footer (phase R4)."""
import zoneinfo

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import chrome as rules
from .auth_views import ProtectedView
from .content_views import Conflict, site_navigation
from .models import ContentAudit, SiteChrome, SiteProfile, SiteSettings

# The time zones offered in the Studio dropdown (the full list is long; any valid IANA name is accepted).
COMMON_TIME_ZONES = sorted({
    'Africa/Lagos', 'Africa/Accra', 'Africa/Abidjan', 'Africa/Cairo', 'Africa/Johannesburg', 'Africa/Nairobi',
    'Africa/Kigali', 'Africa/Casablanca', 'Africa/Dakar', 'Africa/Addis_Ababa', 'Africa/Kampala', 'Africa/Dar_es_Salaam',
    'Africa/Douala', 'Africa/Kinshasa', 'Africa/Luanda', 'Africa/Harare', 'Africa/Lusaka', 'Africa/Tunis',
    'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles',
    'America/Toronto', 'America/Sao_Paulo', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo',
    'Australia/Sydney', 'UTC',
} & zoneinfo.available_timezones())


def chrome_values(chrome):
    if chrome is None:
        return {'navigation': rules.complete_navigation([]), **rules.DEFAULT_SETTINGS}
    return {'navigation': rules.complete_navigation(chrome.navigation),
            **{field: getattr(chrome, field) for field in rules.SETTING_FIELDS}}


def public_chrome_for(profile, settings, navigation_keys):
    chrome = SiteChrome.objects.filter(profile=profile).first()
    values = chrome_values(chrome)
    return rules.public_chrome(values['navigation'], values, set(navigation_keys), profile.headline)


def studio_payload(profile, chrome):
    settings = SiteSettings.objects.filter(profile=profile).first()
    published = set(site_navigation(profile, settings)) if settings else set()
    return {
        'profile': profile.pk,
        'revision': chrome.revision if chrome else 0,
        'values': chrome_values(chrome),
        'pages': [{'key': key, 'label': label, 'path': path, 'has_content': key in published}
                  for key, (label, path) in rules.PAGES.items()],
        'availability': [{'key': key, 'text': text} for key, text in rules.AVAILABILITY.items()],
        'time_zones': COMMON_TIME_ZONES,
        'limits': {'header': rules.MAX_HEADER, 'items': rules.MAX_ITEMS},
        'headline': profile.headline,
    }


@extend_schema(exclude=True)
class SiteChromeAdminView(ProtectedView):
    audit_action = 'site-chrome.saved'

    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10:
            raise ValidationError('A valid profile is required.')
        profile = generics.get_object_or_404(SiteProfile, pk=profile_id)
        chrome = SiteChrome.objects.filter(profile=profile).first()
        return Response(studio_payload(profile, chrome), headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        profile_id, expected = data.get('profile'), data.get('expected_revision')
        if not isinstance(profile_id, int) or not isinstance(expected, int) or expected < 0:
            raise ValidationError({'profile': ['A valid profile and expected_revision are required.']})
        profile = generics.get_object_or_404(SiteProfile.objects.select_for_update(), pk=profile_id)
        values = {field: data.get(field, rules.DEFAULT_SETTINGS[field]) for field in rules.SETTING_FIELDS}
        for field in rules.TEXT_LIMITS:
            if isinstance(values[field], str):
                values[field] = values[field].strip()
        for field in ('header_cta_href', 'footer_cta_href'):
            if isinstance(values[field], str):
                values[field] = values[field].strip()
        errors = rules.settings_errors(values)
        navigation = data.get('navigation', [])
        navigation_errors = rules.navigation_errors(navigation)
        if navigation_errors:
            errors['navigation'] = navigation_errors
        if errors:
            raise ValidationError(errors)
        chrome = SiteChrome.objects.select_for_update().filter(profile=profile).first()
        if (chrome.revision if chrome else 0) != expected:
            raise Conflict
        if chrome is None:
            chrome = SiteChrome(profile=profile, revision=0)
        chrome.navigation = rules.clean_navigation(navigation)
        for field in rules.SETTING_FIELDS:
            setattr(chrome, field, values[field])
        chrome.revision += 1
        chrome.updated_by = request.user
        chrome.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='updated', revision=chrome.revision,
                                    entity_type='sitechrome', entity_id=chrome.pk)
        self.audit_object_type, self.audit_object_id = 'sitechrome', str(chrome.pk)
        return Response(studio_payload(profile, chrome), headers={'Cache-Control': 'private, no-store'})
