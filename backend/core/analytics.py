"""Privacy-conscious aggregate analytics and sanitized administrative audit helpers."""
import logging
import re
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from .models import AdminAuditEvent, AnalyticsDaily, PrivacySettings

log = logging.getLogger('core.analytics')

EVENT_TYPES = ('page_view', 'search_submit', 'newsletter_subscribe', 'contact_submit')
SLUG = r'[a-z0-9]+(?:-[a-z0-9]+)*'
_ALLOWED_PATHS = tuple(re.compile(pattern) for pattern in (
    r'^/$',
    r'^/(?:about|profile|my-story|journey|philosophy|vision|education|experience|skills|certifications|resume|portfolio|writing|articles|gallery|initiatives|teaching|speaking|media|influences|services|search|knowledge|contact|newsletter|privacy)$',
    rf'^/(?:articles|portfolio|gallery)/{SLUG}$',
    rf'^/articles/(?:category|tag)/{SLUG}$',
    r'^/(?:feed\.xml|feed\.json|llms\.txt|llms-full\.txt|sitemap\.xml)$',
))
_BOT_PATTERN = re.compile(
    r'bot|crawler|spider|slurp|crawling|monitor|pingdom|uptime|headless|curl|wget|python-requests|axios|postman',
    re.IGNORECASE,
)
_AUDIT_KEYS = ('status_code', 'outcome', 'revision')
_AUDIT_VALUE_LENGTH = 80


def allowed_path(value):
    """Return a normalized public path or None. Query strings and fragments are rejected."""
    if not isinstance(value, str) or not value or len(value) > 200:
        return None
    if '?' in value or '#' in value or '..' in value or '//' in value or '\\' in value:
        return None
    if not all(32 <= ord(character) <= 126 for character in value):
        return None
    return value if any(pattern.fullmatch(value) for pattern in _ALLOWED_PATHS) else None


def is_bot(user_agent):
    """Filter known automation from the request header; the header is never stored."""
    return bool(user_agent and _BOT_PATTERN.search(str(user_agent)[:500]))


def record_event(*, path, event_type, user_agent='', when=None):
    """Increment one aggregate counter. No raw event, IP, cookie or device data is persisted."""
    if not PrivacySettings.current().analytics_enabled:
        return {'recorded': False, 'reason': 'disabled'}
    if is_bot(user_agent):
        return {'recorded': False, 'reason': 'bot'}
    clean_path = allowed_path(path)
    if not clean_path:
        return {'recorded': False, 'reason': 'path'}
    if event_type not in EVENT_TYPES:
        return {'recorded': False, 'reason': 'event'}
    moment = when or timezone.now()
    if not hasattr(moment, 'date'):
        return {'recorded': False, 'reason': 'time'}
    day = moment.date()
    with transaction.atomic():
        row, _ = AnalyticsDaily.objects.select_for_update().get_or_create(
            day=day, path=clean_path, event_type=event_type,
        )
        AnalyticsDaily.objects.filter(pk=row.pk).update(views=F('views') + 1)
    return {'recorded': True, 'reason': 'recorded'}


def sanitize_metadata(values):
    """Keep only a small allowlist of scalar operational facts; never copy request bodies."""
    result = {}
    if not isinstance(values, dict):
        return result
    for key in _AUDIT_KEYS:
        if key not in values:
            continue
        value = values[key]
        if isinstance(value, bool) or isinstance(value, int):
            result[key] = value
        elif isinstance(value, str) and len(value) <= _AUDIT_VALUE_LENGTH and value.isprintable():
            result[key] = value
    return result


def record_admin_audit(*, actor, action, object_type, object_id='', metadata=None):
    """Create one sanitized audit row; caller controls the transaction boundary."""
    if not getattr(actor, 'is_authenticated', False):
        return None
    return AdminAuditEvent.objects.create(
        actor=actor,
        action=str(action)[:80],
        object_type=str(object_type)[:80] or 'unknown',
        object_id=str(object_id or '')[:120],
        metadata=sanitize_metadata(metadata),
    )


def privacy_snapshot():
    item = PrivacySettings.current()
    configured = bool(settings.ANALYTICS_INGEST_SECRET)
    return {
        'analytics_enabled': item.analytics_enabled,
        'analytics_configured': configured,
        'collection_active': item.analytics_enabled and configured,
        'analytics_retention_days': item.analytics_retention_days,
        'audit_retention_days': item.audit_retention_days,
        'external_analytics_enabled': settings.EXTERNAL_ANALYTICS_ENABLED,
        'external_provider': settings.EXTERNAL_ANALYTICS_PROVIDER,
        'data_categories': ['aggregate_page_counts', 'sanitized_admin_action_records'],
        'not_collected': ['ip_address', 'user_agent', 'cookies', 'device_fingerprint', 'raw_request_bodies'],
        'updated_at': item.updated_at.isoformat(),
    }


def apply_retention(*, dry_run, batch_size=1000):
    """Delete expired aggregate and audit rows only when explicitly invoked."""
    batch_size = max(1, min(int(batch_size), 5000))
    privacy = PrivacySettings.current()
    analytics_cutoff = timezone.localdate() - timedelta(days=privacy.analytics_retention_days)
    audit_cutoff = timezone.now() - timedelta(days=privacy.audit_retention_days)
    analytics_rows = AnalyticsDaily.objects.filter(day__lt=analytics_cutoff)
    audit_rows = AdminAuditEvent.objects.filter(timestamp__lt=audit_cutoff)
    result = {
        'dry_run': bool(dry_run),
        'analytics_cutoff': analytics_cutoff.isoformat(),
        'audit_cutoff': audit_cutoff.isoformat(),
        'analytics_rows': analytics_rows.count(),
        'audit_rows': audit_rows.count(),
    }
    if not dry_run:
        analytics_ids = list(analytics_rows.values_list('pk', flat=True)[:batch_size])
        audit_ids = list(audit_rows.values_list('pk', flat=True)[:batch_size])
        result['analytics_deleted'] = AnalyticsDaily.objects.filter(pk__in=analytics_ids).delete()[0]
        result['audit_deleted'] = AdminAuditEvent.objects.filter(pk__in=audit_ids).delete()[0]
    return result
