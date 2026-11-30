"""Manual, bounded newsletter retention cleanup.

This module is never invoked on a schedule or by a request: the
``apply_newsletter_retention`` command must be run explicitly with ``--apply``.
Dry runs only count eligible rows. Every deletion path that removes a subscriber
first records a privacy suppression so the address cannot be mailed again.
"""
import time
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from .models import (NewsletterAdminAudit, NewsletterCooldown, NewsletterDelivery, NewsletterOutboxMessage,
                     NewsletterRateBucket, NewsletterSubscriber, NewsletterSuppression, NewsletterTestDelivery,
                     NewsletterToken)

SETTING_FOR = {
    'tokens': 'NEWSLETTER_RETENTION_TOKEN_DAYS',
    'outbox': 'NEWSLETTER_RETENTION_OUTBOX_DAYS',
    'deliveries': 'NEWSLETTER_RETENTION_DELIVERY_DAYS',
    'unconfirmed': 'NEWSLETTER_RETENTION_UNCONFIRMED_DAYS',
    'audits': 'NEWSLETTER_RETENTION_AUDIT_DAYS',
    'suppressions': 'NEWSLETTER_RETENTION_SUPPRESSION_DAYS',
}
CATEGORIES = ('tokens', 'outbox', 'deliveries', 'unconfirmed', 'audits', 'limits', 'suppressions')


def _cutoff(name, now):
    return now - timedelta(days=int(getattr(settings, SETTING_FOR[name])))


def _queries(now):
    queries = {
        'tokens': NewsletterToken.objects.filter(created_at__lt=_cutoff('tokens', now)),
        'outbox': NewsletterOutboxMessage.objects.filter(created_at__lt=_cutoff('outbox', now)),
        'deliveries': NewsletterDelivery.objects.filter(created_at__lt=_cutoff('deliveries', now)),
        'unconfirmed': NewsletterSubscriber.objects.filter(status='pending',
            created_at__lt=_cutoff('unconfirmed', now)),
        'audits': NewsletterAdminAudit.objects.filter(created_at__lt=_cutoff('audits', now)),
        'limits': None,
        'suppressions': NewsletterSuppression.objects.none(),
    }
    days = int(getattr(settings, 'NEWSLETTER_RETENTION_SUPPRESSION_DAYS'))
    if days:
        active = NewsletterSubscriber.objects.filter(email__iexact=OuterRef('email'))
        queries['suppressions'] = NewsletterSuppression.objects.filter(
            updated_at__lt=now - timedelta(days=days)).filter(~Exists(active))
    return queries


def _limit_queries(now):
    return [NewsletterRateBucket.objects.filter(window__lt=now - timedelta(days=2)),
            NewsletterCooldown.objects.filter(until__lt=now)]


def preview():
    """Count eligible rows without changing anything."""
    now = timezone.now()
    queries = _queries(now)
    counts = {name: queries[name].count() for name in CATEGORIES if queries[name] is not None}
    counts['deliveries'] += NewsletterTestDelivery.objects.filter(
        created_at__lt=_cutoff('deliveries', now)).count()
    counts['limits'] = sum(query.count() for query in _limit_queries(now))
    return counts


def _delete_batches(queryset, batch_size, deadline):
    total = 0
    while time.monotonic() < deadline:
        ids = list(queryset.values_list('pk', flat=True)[:batch_size])
        if not ids:
            break
        with transaction.atomic():
            queryset.model.objects.filter(pk__in=ids).delete()
        total += len(ids)
    return total


def _cleanup_unconfirmed(queryset, batch_size, deadline):
    total = 0
    while time.monotonic() < deadline:
        with transaction.atomic():
            rows = list(queryset.select_for_update()[:batch_size])
            for row in rows:
                # A suppression is created or retained before the address is removed or
                # anonymized. Never downgrade an existing complaint/admin/privacy record.
                if not NewsletterSuppression.objects.filter(email__iexact=row.email).exists():
                    NewsletterSuppression.objects.create(email=row.email, reason='privacy')
                if NewsletterDelivery.objects.filter(subscriber=row).exists():
                    # Delivery rows protect their subscriber; anonymize instead of deleting.
                    row.email = 'deleted-' + uuid.uuid4().hex + '@invalid.example'
                    row.status = 'unsubscribed'
                    row.privacy_policy_version = ''
                    row.consent_requested_at = None
                    row.confirmed_at = None
                    row.unsubscribed_at = timezone.now()
                    row.save()
                else:
                    row.delete()
        if not rows:
            break
        total += len(rows)
    return total


def run(*, apply=False, batch_size=500, max_seconds=30):
    """Return per-category counts. With apply=False nothing is written."""
    now = timezone.now()
    queries = _queries(now)
    if not apply:
        return preview()
    deadline = time.monotonic() + max_seconds
    results = {}
    for name in ('tokens', 'outbox'):
        results[name] = _delete_batches(queries[name], batch_size, deadline)
    results['deliveries'] = _delete_batches(queries['deliveries'], batch_size, deadline)
    results['deliveries'] += _delete_batches(NewsletterTestDelivery.objects.filter(
        created_at__lt=_cutoff('deliveries', now)), batch_size, deadline)
    results['unconfirmed'] = _cleanup_unconfirmed(queries['unconfirmed'], batch_size, deadline)
    results['audits'] = _delete_batches(queries['audits'], batch_size, deadline)
    results['limits'] = sum(_delete_batches(query, batch_size, deadline) for query in _limit_queries(now))
    # Suppression records are always cleaned last so no earlier step can re-add an address
    # that this step is about to remove.
    results['suppressions'] = _delete_batches(queries['suppressions'], batch_size, deadline)
    return results
