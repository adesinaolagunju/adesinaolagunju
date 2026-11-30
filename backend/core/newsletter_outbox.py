"""Durable, privacy-preserving transactional email outbox."""
import base64
import hashlib
import html
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import router, transaction
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.crypto import salted_hmac

from .models import (NewsletterOutboxAttempt, NewsletterOutboxMessage, NewsletterSubscriber,
                     NewsletterSuppression, NewsletterToken)
from .newsletter_provider import ProviderOutcome, retry_at, send


def _db(model, using=None):
    return using or router.db_for_write(model) or 'default'


SUBJECTS = {
    'confirm': 'Confirm your newsletter subscription',
    'resend': 'Confirm your newsletter subscription',
    'welcome': 'Welcome to the newsletter',
    'replacement': 'Newsletter unsubscribe link',
}
BODY = {
    'confirm': 'Please confirm your subscription.',
    'resend': 'Please confirm your subscription.',
    'welcome': 'Thank you for confirming your subscription.',
    'replacement': 'Use this link to unsubscribe from the newsletter.',
}
LABELS = {
    'confirm': 'Confirm subscription', 'resend': 'Confirm subscription',
    'welcome': 'Unsubscribe', 'replacement': 'Unsubscribe',
}


def recipient_hash(address):
    return salted_hmac('newsletter-outbox-recipient', address.strip().lower()).hexdigest()


def outbox_configured():
    from .newsletter_config import configured
    return configured()


def token_for(pk, purpose):
    """Recompute the same 43-character token without storing raw token material."""
    digest = salted_hmac('newsletter-outbox-token', f'{pk}:{purpose}', algorithm='sha256').digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip('=')


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def associated_token_hash(message, purpose):
    return token_hash(token_for(message.pk, purpose))


def recently_enqueued(kind, subscriber, cooldown, using=None):
    if not cooldown or not subscriber:
        return False
    db = _db(NewsletterOutboxMessage, using)
    return NewsletterOutboxMessage.objects.using(db).filter(subscriber=subscriber, kind=kind,
        created_at__gte=timezone.now() - timedelta(seconds=cooldown)).exists()


def enqueue(kind, subscriber, *, token_purpose, token_days, cooldown=0, using=None):
    """Persist email intent with the caller's subscription transaction."""
    if not subscriber or recently_enqueued(kind, subscriber, cooldown, using):
        return None
    db = _db(NewsletterOutboxMessage, using)
    message = NewsletterOutboxMessage.objects.using(db).create(
        kind=kind, subscriber=subscriber, recipient_hash=recipient_hash(subscriber.email),
        token_purpose=token_purpose, token_days=token_days,
    )
    raw = token_for(message.pk, token_purpose)
    NewsletterToken.objects.using(db).create(subscriber=subscriber, purpose=token_purpose,
        token_hash=token_hash(raw), expires_at=timezone.now() + timedelta(days=token_days))
    return message


def _suppressed(subscriber, *, allow_unsubscribe=False, using=None):
    db = _db(NewsletterSuppression, using)
    query = NewsletterSuppression.objects.using(db).filter(email__iexact=subscriber.email)
    if allow_unsubscribe:
        query = query.exclude(reason='unsubscribe')
    return query.exists()


def _eligible(message, subscriber, using=None):
    if not subscriber:
        return 'cancelled', 'subscriber_unavailable'
    if message.kind in ('confirm', 'resend'):
        if subscriber.status == 'confirmed':
            return 'skipped', 'already_confirmed'
        if _suppressed(subscriber, allow_unsubscribe=True, using=using):
            return 'skipped', 'suppressed'
    elif message.kind == 'welcome':
        if subscriber.status != 'confirmed':
            return 'skipped', 'not_confirmed'
    else:
        if subscriber.status != 'confirmed':
            return 'skipped', 'not_confirmed'
        if _suppressed(subscriber, using=using):
            return 'skipped', 'suppressed'
    db = _db(NewsletterToken, using)
    token = NewsletterToken.objects.using(db).filter(token_hash=token_hash(token_for(message.pk, message.token_purpose)),
        purpose=message.token_purpose, used_at__isnull=True, expires_at__gt=timezone.now()).first()
    if not token:
        return 'skipped', 'token_unavailable'
    return None, ''


def _payload(message, subscriber):
    raw = token_for(message.pk, message.token_purpose)
    path = '/newsletter/confirm#' if message.kind in ('confirm', 'resend') else '/newsletter/unsubscribe#'
    url = settings.NEWSLETTER_SITE_URL.rstrip('/') + path + raw
    text = BODY[message.kind]
    payload = {
        'from': settings.DEFAULT_FROM_EMAIL, 'to': [subscriber.email], 'subject': SUBJECTS[message.kind],
        'text': text + '\n\n' + url,
        'html': '<div style="background:#FAFAF7;color:#252A32;font-family:Arial,sans-serif;padding:24px">'
                '<div style="background:#14213D;color:white;padding:20px">Newsletter</div>'
                f'<p>{html.escape(text)}</p><p><a style="background:#167D4B;color:white;padding:12px;display:inline-block" '
                f'href="{html.escape(url, quote=True)}">{html.escape(LABELS[message.kind])}</a></p></div>',
    }
    if message.kind in ('welcome', 'replacement'):
        from .newsletter_config import unsubscribe_headers
        payload['headers'] = unsubscribe_headers(token_for(message.pk, message.token_purpose))
    return payload, f'newsletter-outbox/{message.pk}/{message.token_purpose}'


def claim_one(using=None):
    db = _db(NewsletterOutboxMessage, using)
    now = timezone.now()
    lease = now + timedelta(seconds=max(30, int(getattr(settings, 'NEWSLETTER_LEASE_SECONDS', 120))))
    with transaction.atomic(using=db):
        query = NewsletterOutboxMessage.objects.using(db).select_for_update(skip_locked=True).filter(
            state__in=['pending', 'retry_scheduled']).filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        message = query.order_by('pk').first()
        if not message:
            return None
        claim = uuid.uuid4()
        message.state = 'processing'
        message.claim_id = claim
        message.lease_until = lease
        message.attempts += 1
        message.attempted_at = now
        if not message.first_attempted_at:
            message.first_attempted_at = now
        message.next_retry_at = None
        message.save(using=db, update_fields=['state', 'claim_id', 'lease_until', 'attempts', 'attempted_at',
                                              'first_attempted_at', 'next_retry_at', 'updated_at'])
        NewsletterOutboxAttempt.objects.using(db).create(message=message, claim_id=claim)
        return message.pk, claim


def _finish_attempt(claim, outcome, result=None, next_retry=None, using=None):
    db = _db(NewsletterOutboxAttempt, using)
    NewsletterOutboxAttempt.objects.using(db).filter(claim_id=claim, finished_at__isnull=True).update(
        finished_at=timezone.now(), outcome=outcome,
        failure_class=getattr(result, 'failure_class', ''), provider_status=getattr(result, 'status', None),
        provider_id=getattr(result, 'provider_id', ''), next_retry_at=next_retry)


def process_claim(pk, claim, using=None):
    # The claim was committed by claim_one(); no transaction or row lock is held here.
    db = _db(NewsletterOutboxMessage, using)
    message = NewsletterOutboxMessage.objects.using(db).get(pk=pk)
    if message.state != 'processing' or message.claim_id != claim:
        _finish_attempt(claim, 'lost', using=db)
        return 'lost'
    subscriber = message.subscriber
    skipped, failure_class = _eligible(message, subscriber, db)
    now = timezone.now()
    if skipped:
        _finalize(pk, claim, skipped, failure_class=failure_class, using=db)
        return skipped
    payload, key = _payload(message, subscriber)
    result = send(payload, key)
    if result.outcome == 'retry':
        scheduled = retry_at(message.attempts, message.first_attempted_at, result, now)
        if scheduled:
            _finalize(pk, claim, 'retry_scheduled', result=result, next_retry=scheduled, using=db)
            return 'retry_scheduled'
        result = ProviderOutcome('failed', status=result.status, failure_class='retry_exhausted')
    _finalize(pk, claim, result.outcome, result=result, using=db)
    return result.outcome


def _finalize(pk, claim, outcome, *, result=None, failure_class='', next_retry=None, using=None):
    db = _db(NewsletterOutboxMessage, using)
    now = timezone.now()
    with transaction.atomic(using=db):
        message = NewsletterOutboxMessage.objects.using(db).select_for_update().get(pk=pk)
        if message.state != 'processing' or message.claim_id != claim:
            _finish_attempt(claim, 'lost', using=db)
            return 'lost'
        message.state = outcome
        message.claim_id = None
        message.lease_until = None
        message.failure_class = failure_class or getattr(result, 'failure_class', '')
        message.provider_status = getattr(result, 'status', None)
        message.provider_id = getattr(result, 'provider_id', '')
        message.next_retry_at = next_retry
        if outcome == 'accepted':
            message.sent_at = now
        message.save(using=db)
        _finish_attempt(claim, outcome, result=result, next_retry=next_retry, using=db)
    return outcome


def recover_expired(using=None):
    db = _db(NewsletterOutboxMessage, using)
    now = timezone.now()
    with transaction.atomic(using=db):
        expired = list(NewsletterOutboxMessage.objects.using(db).select_for_update().filter(
            state='processing', lease_until__lt=now))
        for message in expired:
            claim = message.claim_id
            message.state = 'uncertain'
            message.failure_class = 'expired_lease'
            message.claim_id = None
            message.lease_until = None
            message.save(using=db)
            _finish_attempt(claim, 'recovered', using=db)
        return len(expired)


def status_counts(using=None):
    db = _db(NewsletterOutboxMessage, using)
    return dict(NewsletterOutboxMessage.objects.using(db).values_list('state').annotate(total=Count('pk')))
