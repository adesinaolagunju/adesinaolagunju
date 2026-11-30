"""Bounded campaign processing with committed claims and lease-checked finalization.

The final recipient-eligibility check happens immediately before the external provider call.
A recipient can still unsubscribe between that check and provider acceptance; that race is
unavoidable without a provider-side transactional integration and is resolved by the next
scheduled suppression check rather than by silently replaying an ambiguous send.
"""
import base64
import hashlib
import html
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import router, transaction
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone
from django.utils.crypto import salted_hmac

from .models import (NewsletterCampaign, NewsletterDelivery, NewsletterDeliveryAttempt,
                     NewsletterSubscriber, NewsletterSuppression, NewsletterTestDelivery, NewsletterToken)
from .newsletter_provider import ProviderOutcome, retry_at, send


def _db(model, using=None):
    return using or router.db_for_write(model) or 'default'


def campaign_configured():
    from .newsletter_config import campaigns_configured
    return campaigns_configured()


def eligible(using=None):
    db = _db(NewsletterSubscriber, using)
    suppressed = NewsletterSuppression.objects.using(db).filter(email__iexact=OuterRef('email'))
    return NewsletterSubscriber.objects.using(db).filter(status='confirmed').annotate(is_suppressed=Exists(suppressed)).filter(is_suppressed=False)


def render_email(snapshot, unsubscribe_url):
    subject = snapshot['subject']
    body = snapshot['body']
    sender = snapshot.get('sender_name', settings.NEWSLETTER_SENDER_NAME)
    address = snapshot.get('mailing_address', settings.NEWSLETTER_MAILING_ADDRESS)
    privacy = snapshot.get('privacy_url', settings.NEWSLETTER_PRIVACY_URL)
    text = f'{body}\n\n{sender}\n{address}\nPrivacy: {privacy}\nUnsubscribe: {unsubscribe_url}'
    safe_body = snapshot.get('body_html')
    if safe_body is None:
        safe_body = '<p>' + '<br>'.join(html.escape(body).splitlines()) + '</p>'
    preheader = html.escape(snapshot.get('preview_text', ''))
    content = ('<div style="background:#FAFAF7;color:#252A32;font-family:Arial,sans-serif;padding:24px">'
               f'<span style="display:none;max-height:0;overflow:hidden">{preheader}</span>'
               f'<div style="background:#14213D;color:white;padding:20px">{html.escape(sender)}</div>'
               f'<main style="max-width:600px;margin:auto">{safe_body}'
               f'<hr style="border:1px solid #E5B45A"><p>{html.escape(address)}</p>'
               f'<p><a href="{html.escape(privacy, quote=True)}">Privacy policy</a> · '
               f'<a href="{html.escape(unsubscribe_url, quote=True)}">Unsubscribe</a></p></main></div>')
    return {'subject': subject, 'text': text, 'html': content}


def campaign_snapshot(campaign):
    snapshot = {'title': campaign.title, 'subject': campaign.subject, 'preview_text': campaign.preview_text,
                'body': campaign.body, 'sender_name': settings.NEWSLETTER_SENDER_NAME,
                'from_email': settings.DEFAULT_FROM_EMAIL, 'mailing_address': settings.NEWSLETTER_MAILING_ADDRESS,
                'privacy_url': settings.NEWSLETTER_PRIVACY_URL}
    if campaign.rich_body is not None:
        from .newsletter_rendering import render_campaign_body
        rendered = render_campaign_body(campaign.rich_body, campaign.cover_asset_id, campaign.cover_alt)
        snapshot['body_html'] = rendered['html']
        snapshot['body'] = rendered['text']
    return snapshot


def activate(pk, expected_count, using=None):
    db = _db(NewsletterCampaign, using)
    with transaction.atomic(using=db):
        campaign = NewsletterCampaign.objects.using(db).select_for_update().get(pk=pk)
        if campaign.status != 'draft' or campaign.snapshot:
            raise ValueError('Campaign is not an eligible draft.')
        if not campaign_configured():
            raise ValueError('Campaign delivery is disabled or not configured.')
        if not campaign.subject.strip() or not campaign.body.strip():
            raise ValueError('Campaign content is incomplete.')
        subscribers = list(eligible(db).values_list('pk', flat=True))
        if len(subscribers) != expected_count or not subscribers:
            raise ValueError('Recipient count changed or no recipients are eligible.')
        campaign.snapshot = campaign_snapshot(campaign)
        campaign.status = 'sending'
        campaign.save(using=db, update_fields=['snapshot', 'status', 'updated_at'])
        NewsletterDelivery.objects.using(db).bulk_create([NewsletterDelivery(campaign=campaign, subscriber_id=subscriber_id)
                                                          for subscriber_id in subscribers], batch_size=500)
        return len(subscribers)


def recalculate_campaign(campaign_id, using=None):
    """Complete a campaign only when no claimable work remains."""
    db = _db(NewsletterCampaign, using)
    campaign = NewsletterCampaign.objects.using(db).filter(pk=campaign_id, status='sending').first()
    if not campaign:
        return False
    outstanding = NewsletterDelivery.objects.using(db).filter(campaign_id=campaign_id,
        state__in=['pending', 'processing', 'retry_scheduled']).exists()
    if outstanding:
        return False
    campaign.status = 'completed'
    campaign.save(using=db, update_fields=['status', 'updated_at'])
    return True


def cancel_outstanding(campaign, using=None):
    db = _db(NewsletterDelivery, using)
    NewsletterDelivery.objects.using(db).filter(campaign=campaign, state__in=['pending', 'retry_scheduled']).update(
        state='cancelled', next_retry_at=None, claim_id=None, lease_until=None)
    recalculate_campaign(campaign.pk, db)


def delivery_token(pk):
    digest = salted_hmac('newsletter-delivery-unsubscribe', str(pk), algorithm='sha256').digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip('=')


def _claim_lease():
    return timezone.now() + timedelta(seconds=max(30, int(getattr(settings, 'NEWSLETTER_LEASE_SECONDS', 120))))


def claim_one(campaign_id=None, using=None):
    db = _db(NewsletterDelivery, using)
    now = timezone.now()
    with transaction.atomic(using=db):
        query = NewsletterDelivery.objects.using(db).select_for_update(skip_locked=True).filter(
            campaign__status='sending', state__in=['pending', 'retry_scheduled']).filter(
            Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        if campaign_id:
            query = query.filter(campaign_id=campaign_id)
        delivery = query.order_by('pk').first()
        if not delivery:
            return None
        claim = uuid.uuid4()
        delivery.state = 'processing'
        delivery.claim_id = claim
        delivery.lease_until = _claim_lease()
        delivery.attempts += 1
        delivery.attempted_at = now
        if not delivery.first_attempted_at:
            delivery.first_attempted_at = now
        delivery.next_retry_at = None
        delivery.save(using=db, update_fields=['state', 'claim_id', 'lease_until', 'attempts', 'attempted_at',
                                               'first_attempted_at', 'next_retry_at', 'updated_at'])
        NewsletterDeliveryAttempt.objects.using(db).create(delivery=delivery, claim_id=claim)
        return delivery.pk, claim


def _finish_attempt(claim, outcome, result=None, next_retry=None, using=None):
    db = _db(NewsletterDeliveryAttempt, using)
    NewsletterDeliveryAttempt.objects.using(db).filter(claim_id=claim, finished_at__isnull=True).update(
        finished_at=timezone.now(), outcome=outcome,
        failure_class=getattr(result, 'failure_class', ''), provider_status=getattr(result, 'status', None),
        provider_id=getattr(result, 'provider_id', ''), next_retry_at=next_retry)


def _preflight(delivery, using=None):
    db = _db(NewsletterDelivery, using)
    campaign = NewsletterCampaign.objects.using(db).get(pk=delivery.campaign_id)
    subscriber = NewsletterSubscriber.objects.using(db).get(pk=delivery.subscriber_id)
    if campaign.status != 'sending':
        return None, 'cancelled' if campaign.status == 'cancelled' else 'skipped', 'campaign_not_sending'
    if subscriber.status != 'confirmed' or NewsletterSuppression.objects.using(db).filter(email__iexact=subscriber.email).exists():
        return None, 'skipped', 'recipient_ineligible'
    if not campaign_configured():
        return None, 'skipped', 'configuration'
    if not isinstance(campaign.snapshot, dict) or not campaign.snapshot.get('subject'):
        return None, 'failed', 'snapshot_missing'
    raw = delivery_token(delivery.pk)
    token_hash = hashlib.sha256(raw.encode()).hexdigest()
    with transaction.atomic(using=db):
        NewsletterToken.objects.using(db).get_or_create(token_hash=token_hash, defaults={
            'subscriber': subscriber, 'purpose': 'unsubscribe',
            'expires_at': timezone.now() + timedelta(days=365)})
    url = settings.NEWSLETTER_SITE_URL.rstrip('/') + '/newsletter/unsubscribe#' + raw
    snapshot = campaign.snapshot
    from .newsletter_config import unsubscribe_headers
    payload = {'from': snapshot.get('from_email', settings.DEFAULT_FROM_EMAIL), 'to': [subscriber.email],
               **render_email(snapshot, url), 'headers': unsubscribe_headers(raw)}
    key = f'newsletter-campaign/{campaign.pk}/{subscriber.pk}'
    return (payload, key), '', ''


def _finalize(pk, claim, outcome, *, result=None, failure_class='', next_retry=None, using=None):
    db = _db(NewsletterDelivery, using)
    now = timezone.now()
    with transaction.atomic(using=db):
        delivery = NewsletterDelivery.objects.using(db).select_for_update().get(pk=pk)
        if delivery.state != 'processing' or delivery.claim_id != claim:
            _finish_attempt(claim, 'lost', using=db)
            return 'lost'
        campaign = NewsletterCampaign.objects.using(db).get(pk=delivery.campaign_id)
        if campaign.status != 'sending' and outcome not in ('cancelled', 'skipped'):
            failure_class = 'cancelled_during_send'
            outcome = 'uncertain' if outcome == 'accepted' else 'cancelled'
        delivery.state = outcome
        delivery.claim_id = None
        delivery.lease_until = None
        delivery.failure_class = failure_class or getattr(result, 'failure_class', '')
        delivery.provider_status = getattr(result, 'status', None)
        delivery.provider_id = getattr(result, 'provider_id', '')
        delivery.next_retry_at = next_retry
        if outcome == 'accepted':
            delivery.sent_at = now
        delivery.save(using=db)
        _finish_attempt(claim, outcome, result=result, next_retry=next_retry, using=db)
        recalculate_campaign(delivery.campaign_id, db)
    return outcome


def process_claim(pk, claim, using=None):
    # The claim transaction was committed by claim_one(); this method never holds row locks
    # while the provider request is in flight.
    db = _db(NewsletterDelivery, using)
    delivery = NewsletterDelivery.objects.using(db).get(pk=pk)
    if delivery.state != 'processing' or delivery.claim_id != claim:
        _finish_attempt(claim, 'lost', using=db)
        return 'lost'
    prepared, outcome, failure_class = _preflight(delivery, db)
    if not prepared:
        return _finalize(pk, claim, outcome, failure_class=failure_class, using=db)
    payload, key = prepared
    result = send(payload, key)
    if result.outcome == 'retry':
        scheduled = retry_at(delivery.attempts, delivery.first_attempted_at, result)
        if scheduled:
            return _finalize(pk, claim, 'retry_scheduled', result=result, next_retry=scheduled, using=db)
        result = ProviderOutcome('failed', status=result.status, failure_class='retry_exhausted')
    return _finalize(pk, claim, result.outcome, result=result, using=db)


def recover_expired(using=None):
    db = _db(NewsletterDelivery, using)
    campaign_ids = set()
    with transaction.atomic(using=db):
        expired = list(NewsletterDelivery.objects.using(db).select_for_update().filter(
            state='processing', lease_until__lt=timezone.now()))
        for delivery in expired:
            campaign_ids.add(delivery.campaign_id)
            claim = delivery.claim_id
            delivery.state = 'uncertain'
            delivery.failure_class = 'expired_lease'
            delivery.claim_id = None
            delivery.lease_until = None
            delivery.save(using=db)
            _finish_attempt(claim, 'recovered', result=ProviderOutcome('uncertain', failure_class='expired_lease'), using=db)
    for campaign_id in campaign_ids:
        recalculate_campaign(campaign_id, db)
    return len(expired)


def create_test_delivery(campaign, recipient, using=None):
    db = _db(NewsletterTestDelivery, using)
    recipient = recipient.strip().lower()
    now = timezone.now()
    snapshot = campaign.snapshot or campaign_snapshot(campaign)
    with transaction.atomic(using=db):
        test = NewsletterTestDelivery.objects.using(db).create(
            campaign=campaign, recipient_hash=salted_hmac('newsletter-test', recipient).hexdigest(),
            snapshot=snapshot, claim_id=uuid.uuid4(), lease_until=_claim_lease(), attempts=1,
            first_attempted_at=now, attempted_at=now)
    return test.pk, test.claim_id


def _test_recipient(recipient_hash):
    for address in settings.NEWSLETTER_TEST_RECIPIENTS:
        if salted_hmac('newsletter-test', address.strip().lower()).hexdigest() == recipient_hash:
            return address.strip().lower()
    return None


def process_test_claim(pk, claim, using=None):
    db = _db(NewsletterTestDelivery, using)
    test = NewsletterTestDelivery.objects.using(db).get(pk=pk)
    if test.state != 'processing' or test.claim_id != claim:
        return 'lost'
    address = _test_recipient(test.recipient_hash)
    outcome, failure_class = 'failed', 'recipient_unavailable'
    provider_id, status = '', None
    if address and not campaign_configured():
        outcome, failure_class = 'skipped', 'configuration'
    elif address and isinstance(test.snapshot, dict):
        snapshot = test.snapshot
        result = render_email(snapshot, settings.NEWSLETTER_SITE_URL.rstrip('/') + '/newsletter')
        result['subject'] = '[TEST] ' + result['subject']
        payload = {'from': snapshot.get('from_email', settings.DEFAULT_FROM_EMAIL), 'to': [address], **result}
        provider = send(payload, f'newsletter-test/{test.pk}')
        outcome, failure_class = provider.outcome, provider.failure_class
        provider_id, status = provider.provider_id, provider.status
    with transaction.atomic(using=db):
        current = NewsletterTestDelivery.objects.using(db).select_for_update().get(pk=pk)
        if current.state != 'processing' or current.claim_id != claim:
            return 'lost'
        current.state = outcome
        current.failure_class = failure_class
        current.provider_id = provider_id
        current.provider_status = status
        current.claim_id = None
        current.lease_until = None
        current.save(using=db)
    return outcome


def recover_expired_tests(using=None):
    db = _db(NewsletterTestDelivery, using)
    return NewsletterTestDelivery.objects.using(db).filter(state='processing', lease_until__lt=timezone.now()).update(
        state='uncertain', failure_class='expired_lease', claim_id=None, lease_until=None)


def manual_retry_allowed(delivery, now=None):
    """Conservative admin retry eligibility.

    Only a definitive provider rejection (4xx other than 409) may be queued again.
    Ambiguous outcomes, expired leases, suppressions and exhausted budgets stay terminal:
    replaying them risks a duplicate email. The provider idempotency key is reused by the
    worker, so a retry inside the retention window cannot produce a second send.
    """
    now = now or timezone.now()
    if delivery.state == 'uncertain':
        return False, 'Uncertain outcomes cannot be retried safely.'
    if delivery.state != 'failed':
        return False, 'Only definitively failed deliveries can be queued again.'
    if delivery.failure_class != 'provider_rejected':
        return False, 'Uncertain, skipped or suppressed outcomes cannot be retried safely.'
    if delivery.attempts >= max(1, int(getattr(settings, 'NEWSLETTER_MAX_ATTEMPTS', 3))):
        return False, 'The attempt limit has been reached.'
    retention = max(3600, int(getattr(settings, 'NEWSLETTER_IDEMPOTENCY_RETENTION_SECONDS', 86400)))
    if not delivery.first_attempted_at or now >= delivery.first_attempted_at + timedelta(seconds=retention):
        return False, 'The provider idempotency window has expired.'
    if delivery.campaign_id and delivery.campaign.status not in ('sending', 'paused'):
        return False, 'The campaign is not active.'
    return True, 'A provider rejection can be queued again with the same idempotency key.'


def queue_manual_retry(delivery, using=None):
    """Reset a definitively failed delivery so the bounded worker can try again."""
    db = _db(NewsletterDelivery, using)
    now = timezone.now()
    with transaction.atomic(using=db):
        row = NewsletterDelivery.objects.using(db).select_for_update().get(pk=delivery.pk)
        allowed, reason = manual_retry_allowed(row, now)
        if not allowed:
            return False, reason
        row.state = 'retry_scheduled'
        row.next_retry_at = now + timedelta(seconds=1)
        row.claim_id = None
        row.lease_until = None
        row.failure_class = 'provider_rejected'
        row.save(using=db, update_fields=['state', 'next_retry_at', 'claim_id', 'lease_until', 'failure_class', 'updated_at'])
    return True, 'Queued for bounded retry.'


def delivery_details(campaign_id, using=None):
    db = _db(NewsletterDelivery, using)
    deliveries = NewsletterDelivery.objects.using(db).filter(campaign_id=campaign_id).select_related('subscriber').order_by('pk')
    return [{
        'id': row.pk, 'state': row.state, 'attempts': row.attempts, 'attempted_at': row.attempted_at,
        'next_retry_at': row.next_retry_at, 'failure_class': row.failure_class,
        'provider_status': row.provider_status, 'provider_id': row.provider_id, 'sent_at': row.sent_at,
        'attempt_log': [{
            'started_at': attempt.started_at, 'finished_at': attempt.finished_at, 'outcome': attempt.outcome,
            'failure_class': attempt.failure_class, 'provider_status': attempt.provider_status,
            'next_retry_at': attempt.next_retry_at,
        } for attempt in row.attempt_log.using(db).order_by('-started_at')],
    } for row in deliveries[:200]]
