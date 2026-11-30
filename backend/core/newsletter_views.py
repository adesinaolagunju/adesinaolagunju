"""Private newsletter opt-in. Public responses do not reveal subscription status."""
import hashlib
import csv
import hmac
import io
import re
import uuid
from datetime import timedelta
from urllib.parse import parse_qs

from django.conf import settings
from django.db import IntegrityError, router, transaction
from django.db.models import F, Count, Q
from django.db.models.functions import TruncMonth
from django.http import HttpResponse, StreamingHttpResponse
from django.core.paginator import Paginator, EmptyPage
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from django.utils.crypto import salted_hmac
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import Throttled
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .models import (NewsletterAdminAudit, NewsletterCampaign, NewsletterConsentEvent, NewsletterCooldown,
                     NewsletterDelivery, NewsletterOutboxMessage, NewsletterRateBucket, NewsletterSubscriber,
                     NewsletterSuppression, NewsletterTestDelivery, NewsletterToken)
from .newsletter_config import configured as _configured
from .newsletter_outbox import enqueue, recently_enqueued, status_counts


def configured():
    """Feature gate with full configuration validation; never exposes setting values."""
    return _configured()


def newsletter_db():
    """Database that owns newsletter writes, including under an explicit test router."""
    return router.db_for_write(NewsletterSubscriber) or 'default'


def client_identifier(request):
    """Privacy-preserving client key from a trusted BFF or the socket peer address.

    Forwarded headers are ignored. A caller may only supply an explicit client id when it
    authenticates as the internal BFF with the shared secret; otherwise REMOTE_ADDR is used.
    """
    secret = getattr(settings, 'INTERNAL_AUTH_SECRET', '')
    supplied = request.headers.get('X-Internal-Auth', '')
    client = request.headers.get('X-Newsletter-Client-Id', '')
    if secret and hmac.compare_digest(secret, supplied) and re.fullmatch(r'[A-Za-z0-9_-]{16,128}', client or ''):
        return salted_hmac('newsletter-bff-client', client).hexdigest()
    return salted_hmac('newsletter-client', request.META.get('REMOTE_ADDR', 'unknown')).hexdigest()


def on_cooldown(scope, identifier, seconds, using=None):
    """Return True when a privacy-keyed cooldown is active, otherwise start it."""
    if not seconds:
        return False
    db = using or router.db_for_write(NewsletterCooldown) or 'default'
    key = salted_hmac('newsletter-cooldown', f'{scope}:{identifier}').hexdigest()
    now = timezone.now()
    with transaction.atomic(using=db):
        NewsletterCooldown.objects.using(db).filter(until__lt=now).delete()
        row = NewsletterCooldown.objects.using(db).select_for_update().filter(key=key).first()
        if row and row.until > now:
            return True
        if row:
            row.until = now + timedelta(seconds=seconds)
            row.save(using=db, update_fields=['until'])
        else:
            NewsletterCooldown.objects.using(db).create(key=key, until=now + timedelta(seconds=seconds))
    return False


def rate_limit(scope, limit, using=None):
    # A global database-backed budget is safe behind any proxy and shared by workers.
    # It is deliberately conservative; trusted edge per-client controls are still needed.
    db = using or newsletter_db()
    now = timezone.now()
    window = now.replace(minute=0, second=0, microsecond=0)
    key = hashlib.sha256(f'{scope}:{window.isoformat()}'.encode()).hexdigest()
    with transaction.atomic(using=db):
        NewsletterRateBucket.objects.using(db).filter(window__lt=window - timedelta(days=2)).delete()
        NewsletterRateBucket.objects.using(db).get_or_create(key=key, defaults={'window': window})
        updated = NewsletterRateBucket.objects.using(db).filter(key=key, count__lt=limit).update(count=F('count') + 1)
    if not updated:
        raise Throttled(wait=3600)


class SubscriptionInput(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    consent = serializers.BooleanField()

    def validate_consent(self, value):
        if value is not True:
            raise serializers.ValidationError('Consent is required.')
        return value


class TokenInput(serializers.Serializer):
    token = serializers.RegexField(r'^[A-Za-z0-9_-]{43}$')


class ReplacementInput(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


@extend_schema(exclude=True)
class NewsletterStatusView(APIView):
    """Privacy-safe availability flag for the public interface; no values are disclosed."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({'available': configured()}, headers={'Cache-Control': 'no-store'})


@extend_schema(exclude=True)
class NewsletterReplacementView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        db = newsletter_db()
        rate_limit('replacement', settings.NEWSLETTER_REQUEST_LIMIT, using=db)
        rate_limit('replacement-client:' + client_identifier(request), settings.NEWSLETTER_CLIENT_LIMIT, using=db)
        serializer = ReplacementInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        address = serializer.validated_data['email'].strip().lower()
        if not configured():
            return Response({'error': 'Newsletter is currently unavailable.'}, status=503, headers={'Cache-Control': 'no-store'})
        address_key = salted_hmac('newsletter-address', address).hexdigest()
        if on_cooldown('replacement', address_key, settings.NEWSLETTER_REPLACEMENT_COOLDOWN_SECONDS, using=db):
            return Response({'error': 'Please try again later.'}, status=429, headers={'Cache-Control': 'no-store'})
        rate_limit('replacement-address:' + address_key, settings.NEWSLETTER_ADDRESS_LIMIT, using=db)
        with transaction.atomic(using=db):
            subscriber = NewsletterSubscriber.objects.using(db).filter(email__iexact=address, status='confirmed').first()
            suppressed = NewsletterSuppression.objects.using(db).filter(email__iexact=address).exists()
            if subscriber and not suppressed:
                cooldown = settings.NEWSLETTER_REPLACEMENT_COOLDOWN_SECONDS
                enqueue('replacement', subscriber, token_purpose='unsubscribe', token_days=365, cooldown=cooldown, using=db)
        return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})


@extend_schema(exclude=True)
class SubscribeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        db = newsletter_db()
        rate_limit('subscribe', settings.NEWSLETTER_REQUEST_LIMIT, using=db)
        rate_limit('client:' + client_identifier(request), settings.NEWSLETTER_CLIENT_LIMIT, using=db)
        serializer = SubscriptionInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not configured():
            return Response({'error': 'Newsletter subscription is currently unavailable.'}, status=503, headers={'Cache-Control': 'no-store'})
        address = serializer.validated_data['email'].strip().lower()
        address_key = salted_hmac('newsletter-address', address).hexdigest()
        if on_cooldown('subscribe', address_key, settings.NEWSLETTER_SUBSCRIBE_COOLDOWN_SECONDS, using=db):
            return Response({'error': 'Please try again later.'}, status=429, headers={'Cache-Control': 'no-store'})
        rate_limit('address:' + address_key, settings.NEWSLETTER_ADDRESS_LIMIT, using=db)
        try:
            with transaction.atomic(using=db):
                subscriber, _ = NewsletterSubscriber.objects.using(db).get_or_create(email=address)
                subscriber = NewsletterSubscriber.objects.using(db).select_for_update().get(pk=subscriber.pk)
                suppressed = NewsletterSuppression.objects.using(db).filter(email__iexact=address).exclude(reason='unsubscribe').exists()
                pending_confirm = NewsletterToken.objects.using(db).filter(subscriber=subscriber, purpose='confirm',
                    used_at__isnull=True, expires_at__gt=timezone.now()).exists()
                if subscriber.status == 'confirmed' or suppressed or pending_confirm:
                    return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})
                subscriber.status = 'pending'
                subscriber.consent_requested_at = timezone.now()
                subscriber.privacy_policy_version = settings.NEWSLETTER_PRIVACY_POLICY_VERSION
                subscriber.save(using=db)
                NewsletterConsentEvent.objects.using(db).create(subscriber=subscriber, event='requested',
                    privacy_policy_version=subscriber.privacy_policy_version)
                NewsletterToken.objects.using(db).filter(subscriber=subscriber, purpose='confirm', used_at__isnull=True).delete()
                enqueue('confirm', subscriber, token_purpose='confirm', token_days=2, using=db)
        except IntegrityError:
            return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})
        return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})


@extend_schema(exclude=True)
class NewsletterResendView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        db = newsletter_db()
        rate_limit('resend', settings.NEWSLETTER_REQUEST_LIMIT, using=db)
        rate_limit('resend-client:' + client_identifier(request), settings.NEWSLETTER_CLIENT_LIMIT, using=db)
        serializer = ReplacementInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        address = serializer.validated_data['email'].strip().lower()
        if not configured():
            return Response({'error': 'Newsletter is currently unavailable.'}, status=503, headers={'Cache-Control': 'no-store'})
        address_key = salted_hmac('newsletter-address', address).hexdigest()
        if on_cooldown('resend', address_key, settings.NEWSLETTER_CONFIRM_RESEND_COOLDOWN_SECONDS, using=db):
            return Response({'error': 'Please try again later.'}, status=429, headers={'Cache-Control': 'no-store'})
        rate_limit('resend-address:' + address_key, settings.NEWSLETTER_ADDRESS_LIMIT, using=db)
        cooldown = settings.NEWSLETTER_CONFIRM_RESEND_COOLDOWN_SECONDS
        with transaction.atomic(using=db):
            subscriber = NewsletterSubscriber.objects.using(db).filter(email__iexact=address, status='pending').first()
            suppressed = NewsletterSuppression.objects.using(db).filter(email__iexact=address).exclude(reason='unsubscribe').exists()
            if subscriber and not suppressed and not recently_enqueued('resend', subscriber, cooldown, using=db):
                NewsletterToken.objects.using(db).filter(subscriber=subscriber, purpose='confirm', used_at__isnull=True).delete()
                enqueue('resend', subscriber, token_purpose='confirm', token_days=2, cooldown=cooldown, using=db)
        return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})


def verify_token_limits(request, token, using=None):
    """Bound verification attempts per token and per client without storing the token."""
    db = using or newsletter_db()
    rate_limit('token-verify:' + salted_hmac('newsletter-token-verify', token).hexdigest(),
               settings.NEWSLETTER_TOKEN_VERIFY_LIMIT, using=db)
    rate_limit('token-client:' + client_identifier(request), settings.NEWSLETTER_TOKEN_LIMIT, using=db)


def apply_unsubscribe(token, using=None):
    """Idempotently suppress a verified unsubscribe token; no raw token is logged."""
    db = using or newsletter_db()
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    now = timezone.now()
    with transaction.atomic(using=db):
        row = NewsletterToken.objects.using(db).select_for_update().filter(token_hash=token_hash,
                                                                 purpose='unsubscribe').first()
        if not row:
            return False
        subscriber = NewsletterSubscriber.objects.using(db).select_for_update().get(pk=row.subscriber_id)
        already = (row.used_at is not None and subscriber.status == 'unsubscribed'
                   and NewsletterSuppression.objects.using(db).filter(email__iexact=subscriber.email,
                                                                       reason='unsubscribe').exists())
        if already:
            return True
        if row.used_at or row.expires_at <= now:
            return False
        row.used_at = now
        row.save(using=db, update_fields=['used_at'])
        NewsletterToken.objects.using(db).filter(subscriber=subscriber, used_at__isnull=True).exclude(pk=row.pk).update(used_at=now)
        subscriber.status = 'unsubscribed'
        subscriber.unsubscribed_at = now
        subscriber.save(using=db, update_fields=['status', 'unsubscribed_at', 'updated_at'])
        if not NewsletterSuppression.objects.using(db).filter(email__iexact=subscriber.email).exists():
            NewsletterSuppression.objects.using(db).create(email=subscriber.email, reason='unsubscribe')
        NewsletterConsentEvent.objects.using(db).create(subscriber=subscriber, event='unsubscribed',
            privacy_policy_version=subscriber.privacy_policy_version)
    return True


@extend_schema(exclude=True)
class NewsletterTokenView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, purpose):
        db = newsletter_db()
        serializer = TokenInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        token = serializer.validated_data['token']
        verify_token_limits(request, token, using=db)
        if purpose == 'unsubscribe':
            if not apply_unsubscribe(token, using=db):
                return Response({'error': 'This link is invalid or expired.'}, status=400, headers={'Cache-Control': 'no-store'})
            return Response({'ok': True}, headers={'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'})
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        with transaction.atomic(using=db):
            row = NewsletterToken.objects.using(db).select_for_update().filter(token_hash=token_hash, purpose=purpose,
                used_at__isnull=True, expires_at__gt=timezone.now()).first()
            if not row:
                return Response({'error': 'This link is invalid or expired.'}, status=400, headers={'Cache-Control': 'no-store'})
            subscriber = NewsletterSubscriber.objects.using(db).select_for_update().get(pk=row.subscriber_id)
            if NewsletterSuppression.objects.using(db).filter(email__iexact=subscriber.email).exclude(reason='unsubscribe').exists():
                return Response({'error': 'This link is invalid or expired.'}, status=400, headers={'Cache-Control': 'no-store'})
            row.used_at = timezone.now()
            row.save(using=db, update_fields=['used_at'])
            NewsletterToken.objects.using(db).filter(subscriber=subscriber, used_at__isnull=True).exclude(pk=row.pk).update(used_at=timezone.now())
            subscriber.status = 'confirmed'
            subscriber.confirmed_at = timezone.now()
            subscriber.unsubscribed_at = None
            NewsletterSuppression.objects.using(db).filter(email__iexact=subscriber.email, reason='unsubscribe').delete()
            subscriber.save(using=db, update_fields=['status', 'confirmed_at', 'unsubscribed_at', 'updated_at'])
            if configured():
                NewsletterToken.objects.using(db).filter(subscriber=subscriber, purpose='unsubscribe',
                                                        used_at__isnull=True).delete()
                enqueue('welcome', subscriber, token_purpose='unsubscribe', token_days=365, using=db)
            NewsletterConsentEvent.objects.using(db).create(subscriber=subscriber, event='confirmed',
                privacy_policy_version=subscriber.privacy_policy_version)
        return Response({'ok': True}, headers={'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'})


@extend_schema(exclude=True)
class NewsletterOneClickView(APIView):
    """RFC 8058 one-click unsubscribe: only an intentional form POST changes state."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, token):
        # Mail clients and link previews GET this URL; never unsubscribe on a GET.
        page = ('<!doctype html><html lang="en"><head><meta name="robots" content="noindex,nofollow">'
                '<title>Unsubscribe</title></head><body><p>To unsubscribe, use the one-click link '
                'in your email client or the unsubscribe page on the website.</p></body></html>')
        return HttpResponse(page, content_type='text/html; charset=utf-8', headers={
            'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer'})

    def post(self, request, token):
        headers = {'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
                   'Referrer-Policy': 'no-referrer'}
        if not (request.content_type or '').startswith('application/x-www-form-urlencoded') or len(request.body) > 4096:
            return Response({'error': 'Invalid request.'}, status=400, headers=headers)
        params = parse_qs(request.body.decode('ascii', 'ignore'))
        if not any(value == 'One-Click' for value in params.get('List-Unsubscribe', [])):
            return Response({'error': 'Invalid request.'}, status=400, headers=headers)
        if not re.fullmatch(r'[A-Za-z0-9_-]{43}', token or ''):
            return Response({'error': 'This link is invalid or expired.'}, status=400, headers=headers)
        db = newsletter_db()
        verify_token_limits(request, token, using=db)
        if not apply_unsubscribe(token, using=db):
            return Response({'error': 'This link is invalid or expired.'}, status=400, headers=headers)
        return HttpResponse(status=200, headers=headers)


def filter_subscribers(request):
    """Shared subscriber filters for the private list and CSV export."""
    rows = NewsletterSubscriber.objects.all()
    search = request.query_params.get('search', '').strip()[:254]
    status = request.query_params.get('status', '')
    if search:
        rows = rows.filter(email__icontains=search)
    if status in ('pending', 'confirmed', 'unsubscribed'):
        rows = rows.filter(status=status)
    for key, lookup in (('from', 'created_at__date__gte'), ('to', 'created_at__date__lte')):
        raw = request.query_params.get(key, '')
        if raw:
            try:
                date = parse_date(raw)
            except ValueError:
                date = None
            if not date:
                return None, 'Invalid date.'
            rows = rows.filter(**{lookup: date})
    orderings = {'created': '-created_at', 'confirmed': '-confirmed_at', 'status': 'status'}
    return rows.order_by(orderings.get(request.query_params.get('sort'), '-created_at'), '-pk'), None


@extend_schema(exclude=True)
class NewsletterSubscribersView(ProtectedView):
    def get(self, request):
        rows, error = filter_subscribers(request)
        if error:
            return Response({'error': error}, status=400, headers={'Cache-Control': 'private, no-store'})
        paginator = Paginator(rows, 25)
        try:
            page = paginator.page(request.query_params.get('page', '1'))
        except (EmptyPage, ValueError):
            return Response({'error': 'Invalid page.'}, status=400, headers={'Cache-Control': 'private, no-store'})
        all_subscribers = NewsletterSubscriber.objects.all()
        counts = dict(all_subscribers.values_list('status').annotate(total=Count('pk')))
        growth = list(all_subscribers.annotate(month=TruncMonth('created_at')).values('month').annotate(total=Count('pk')).order_by('-month')[:12])
        return Response({'results': list(page.object_list.values('id', 'email', 'status', 'created_at', 'consent_requested_at',
            'confirmed_at', 'unsubscribed_at', 'privacy_policy_version')), 'page': page.number, 'pages': paginator.num_pages,
            'filtered_count': paginator.count, 'counts': {'total': sum(counts.values()), 'pending': counts.get('pending', 0),
            'confirmed': counts.get('confirmed', 0), 'unsubscribed': counts.get('unsubscribed', 0),
            'suppressed': NewsletterSuppression.objects.count()}, 'growth': growth}, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class NewsletterSubscriberDetailView(ProtectedView):
    def get(self, request, pk):
        row = get_object_or_404(NewsletterSubscriber, pk=pk)
        events = list(row.consent_events.order_by('-created_at').values('event', 'privacy_policy_version', 'created_at'))
        return Response({'id': row.pk, 'email': row.email, 'status': row.status, 'created_at': row.created_at,
            'consent_requested_at': row.consent_requested_at, 'confirmed_at': row.confirmed_at,
            'unsubscribed_at': row.unsubscribed_at, 'privacy_policy_version': row.privacy_policy_version,
            'suppressed': NewsletterSuppression.objects.filter(email__iexact=row.email).exists(), 'history': events},
            headers={'Cache-Control': 'private, no-store'})

    def post(self, request, pk):
        if request.data.get('confirm') is not True or request.data.get('action') not in ('suppress', 'unsuppress'):
            return Response({'error': 'Confirmation required.'}, status=400)
        with transaction.atomic():
            row = get_object_or_404(NewsletterSubscriber.objects.select_for_update(), pk=pk)
            if request.data['action'] == 'suppress':
                NewsletterSuppression.objects.get_or_create(email=row.email, defaults={'reason': 'admin'})
                row.status = 'unsubscribed'
                row.unsubscribed_at = timezone.now()
                row.save()
                row.tokens.filter(used_at__isnull=True).update(used_at=timezone.now())
                NewsletterConsentEvent.objects.create(subscriber=row, event='suppressed', privacy_policy_version=row.privacy_policy_version)
            else:
                NewsletterSuppression.objects.filter(email__iexact=row.email, reason='admin').delete()
            NewsletterAdminAudit.objects.create(actor=request.user, action=request.data['action'])
        return Response({'ok': True}, headers={'Cache-Control': 'private, no-store'})

    def delete(self, request, pk):
        if request.data.get('confirm') is not True:
            return Response({'error': 'Confirmation required.'}, status=400)
        with transaction.atomic():
            row = get_object_or_404(NewsletterSubscriber.objects.select_for_update(), pk=pk)
            suppression = NewsletterSuppression.objects.filter(email__iexact=row.email).first()
            if suppression:
                suppression.reason = 'privacy'
                suppression.save(update_fields=['reason', 'updated_at'])
            else:
                NewsletterSuppression.objects.create(email=row.email, reason='privacy')
            if row.deliveries.exists():
                row.tokens.all().delete()
                row.consent_events.all().delete()
                row.email = f'deleted-{uuid.uuid4().hex}@invalid.example'
                row.status = 'unsubscribed'
                row.privacy_policy_version = ''
                row.consent_requested_at = None
                row.confirmed_at = None
                row.unsubscribed_at = timezone.now()
                row.save()
            else:
                row.delete()
            NewsletterAdminAudit.objects.create(actor=request.user, action='subscriber_delete')
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


def csv_safe(value):
    value = str(value or '')
    return "'" + value if value.startswith(('\t', '\r', '\n')) or value.lstrip().startswith(('=', '+', '-', '@')) else value


@extend_schema(exclude=True)
class NewsletterExportView(ProtectedView):
    def get(self, request):
        rows, error = filter_subscribers(request)
        if error:
            return Response({'error': error}, status=400, headers={'Cache-Control': 'private, no-store'})
        cap = int(getattr(settings, 'NEWSLETTER_EXPORT_MAX_ROWS', 50000))
        headers = {'Content-Disposition': 'attachment; filename="subscribers.csv"',
                   'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
                   'X-Robots-Tag': 'noindex, nofollow'}

        def generate():
            stream = io.StringIO(newline='')
            writer = csv.writer(stream)
            writer.writerow(['Email', 'Status', 'Created', 'Confirmed', 'Policy version'])
            yield stream.getvalue()
            stream.seek(0)
            stream.truncate(0)
            for index, row in enumerate(rows.iterator(chunk_size=500)):
                if index >= cap:
                    break
                writer.writerow([csv_safe(row.email), csv_safe(row.status), csv_safe(row.created_at),
                                 csv_safe(row.confirmed_at), csv_safe(row.privacy_policy_version)])
                yield stream.getvalue()
                stream.seek(0)
                stream.truncate(0)

        NewsletterAdminAudit.objects.create(actor=request.user, action='subscriber_export')
        return StreamingHttpResponse(generate(), content_type='text/csv; charset=utf-8', headers=headers)


class CampaignInput(serializers.Serializer):
    title = serializers.CharField(max_length=180, required=False, allow_blank=True)
    preview_text = serializers.CharField(max_length=250, required=False, allow_blank=True)
    subject = serializers.CharField(max_length=180)
    body = serializers.CharField(max_length=20000, allow_blank=True)
    rich_body = serializers.JSONField(required=False, allow_null=True)
    cover_asset_id = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    cover_alt = serializers.CharField(required=False, allow_blank=True, max_length=200)
    expected_revision = serializers.IntegerField(required=False, min_value=1, write_only=True)

    def validate_subject(self, value):
        if any(ord(char) < 32 or ord(char) == 127 for char in value):
            raise serializers.ValidationError('Invalid subject.')
        return value

    def validate(self, values):
        if values.get('rich_body') is not None:
            from .newsletter_rendering import render_campaign_body
            try:
                rendered = render_campaign_body(values['rich_body'], values.get('cover_asset_id'), values.get('cover_alt', ''))
            except (DjangoValidationError, TypeError, AttributeError) as exc:
                raise serializers.ValidationError('Invalid newsletter content or media.') from exc
            values['rich_body'] = rendered['document']
            values['body'] = rendered['text'][:20000]
        elif not values.get('body', '').strip():
            raise serializers.ValidationError('Content is required.')
        return values


@extend_schema(exclude=True)
class NewsletterCampaignsView(ProtectedView):
    def get(self, request):
        rows = NewsletterCampaign.objects.order_by('-updated_at')[:100]
        states = {}
        for item in NewsletterDelivery.objects.values('campaign_id', 'state').annotate(total=Count('pk')):
            states.setdefault(item['campaign_id'], {})[item['state']] = item['total']
        results = []
        for row in rows:
            deliveries = states.get(row.pk, {})
            results.append({key: getattr(row, key) for key in ('id', 'title', 'subject', 'preview_text', 'body',
                'rich_body', 'cover_asset_id', 'cover_alt', 'revision', 'status', 'updated_at')} |
                {'recipient_count': sum(deliveries.values()), 'deliveries': deliveries})
        return Response({'results': results}, headers={'Cache-Control': 'private, no-store'})

    def post(self, request):
        serializer = CampaignInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        values.pop('expected_revision', None)
        from .newsletter_rendering import sync_campaign_media
        with transaction.atomic():
            row = NewsletterCampaign.objects.create(**values)
            sync_campaign_media(row)
        return Response({'id': row.pk, 'subject': row.subject, 'body': row.body, 'revision': row.revision, 'status': row.status},
                        status=201, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class NewsletterCampaignDetailView(ProtectedView):
    def get(self, request, pk):
        row = get_object_or_404(NewsletterCampaign, pk=pk)
        deliveries = dict(row.deliveries.values_list('state').annotate(total=Count('pk')))
        return Response({key: getattr(row, key) for key in ('id', 'title', 'subject', 'preview_text', 'body',
            'rich_body', 'cover_asset_id', 'cover_alt', 'revision', 'status', 'updated_at')} |
            {'recipient_count': sum(deliveries.values()), 'deliveries': deliveries},
            headers={'Cache-Control': 'private, no-store'})

    def patch(self, request, pk):
        serializer = CampaignInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            row = NewsletterCampaign.objects.select_for_update().filter(pk=pk, status='draft').first()
            if not row:
                return Response({'error': 'Draft unavailable.'}, status=404, headers={'Cache-Control': 'private, no-store'})
            if row.rich_body is not None or serializer.validated_data.get('rich_body') is not None:
                if serializer.validated_data.get('expected_revision') != row.revision:
                    return Response({'error': 'Revision conflict.'}, status=409, headers={'Cache-Control': 'private, no-store'})
                if 'rich_body' not in serializer.validated_data:
                    return Response({'error': 'Rich content is required.'}, status=400, headers={'Cache-Control': 'private, no-store'})
            row.subject = serializer.validated_data['subject']
            row.body = serializer.validated_data['body']
            row.title = serializer.validated_data.get('title', row.title)
            row.preview_text = serializer.validated_data.get('preview_text', row.preview_text)
            if 'rich_body' in serializer.validated_data:
                row.rich_body = serializer.validated_data['rich_body']
            if 'cover_asset_id' in serializer.validated_data:
                row.cover_asset_id = serializer.validated_data['cover_asset_id']
            if 'cover_alt' in serializer.validated_data:
                row.cover_alt = serializer.validated_data['cover_alt']
            row.revision += 1
            row.save()
            from .newsletter_rendering import sync_campaign_media
            sync_campaign_media(row)
        return Response({'id': row.pk, 'subject': row.subject, 'body': row.body, 'revision': row.revision, 'status': row.status},
                        headers={'Cache-Control': 'private, no-store'})

    def delete(self, request, pk):
        if request.data.get('confirm') is not True:
            return Response({'error': 'Confirmation required.'}, status=400)
        with transaction.atomic():
            row = get_object_or_404(NewsletterCampaign.objects.select_for_update(), pk=pk)
            if row.status != 'draft' or row.snapshot or row.deliveries.exists() or row.test_deliveries.exists():
                return Response({'error': 'Campaign cannot be deleted.'}, status=409)
            from .models import MediaUsage
            MediaUsage.objects.filter(content_type=row._meta.label_lower, object_id=row.pk).delete()
            row.delete()
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class NewsletterCampaignActionView(ProtectedView):
    def get(self, request, pk):
        from .newsletter_campaigns import campaign_configured, delivery_details, eligible, render_email
        row = get_object_or_404(NewsletterCampaign, pk=pk)
        from .newsletter_campaigns import campaign_snapshot
        snapshot = row.snapshot or campaign_snapshot(row)
        rendered = render_email(snapshot, settings.NEWSLETTER_SITE_URL.rstrip('/') + '/newsletter/unsubscribe#preview')
        counts = dict(row.deliveries.values_list('state').annotate(total=Count('pk')))
        test_counts = dict(row.test_deliveries.values_list('state').annotate(total=Count('pk')))
        return Response({'preview': rendered, 'title': row.title, 'preview_text': row.preview_text,
                         'sender': snapshot.get('sender_name', settings.NEWSLETTER_SENDER_NAME), 'configured': campaign_configured(),
                         'recipient_count': eligible().count(), 'status': row.status, 'deliveries': counts,
                         'delivery_details': delivery_details(pk), 'test_deliveries': test_counts},
                        headers={'Cache-Control': 'private, no-store'})

    def post(self, request, pk):
        from .newsletter_campaigns import activate
        action = request.data.get('action')
        if request.data.get('confirm') is not True:
            return Response({'error': 'Confirmation required.'}, status=400)
        if action == 'activate':
            count = request.data.get('recipient_count')
            if isinstance(count, bool) or not isinstance(count, int) or count < 1:
                return Response({'error': 'Recipient count required.'}, status=400)
            try:
                count = activate(pk, count)
            except NewsletterCampaign.DoesNotExist:
                return Response({'error': 'Not found.'}, status=404)
            except ValueError:
                return Response({'error': 'Campaign unavailable or recipient count changed.'}, status=409)
            return Response({'queued': count}, headers={'Cache-Control': 'private, no-store'})
        if action == 'test':
            from .newsletter_campaigns import (campaign_configured, create_test_delivery, process_test_claim,
                                               recover_expired_tests)
            email = serializers.EmailField(max_length=254).run_validation(request.data.get('recipient')).lower()
            if not settings.NEWSLETTER_TEST_SEND_ENABLED or not campaign_configured() or email not in settings.NEWSLETTER_TEST_RECIPIENTS:
                return Response({'error': 'Test delivery is unavailable.'}, status=409)
            row = get_object_or_404(NewsletterCampaign, pk=pk)
            recover_expired_tests()
            test_pk, claim = create_test_delivery(row, email)
            state = process_test_claim(test_pk, claim)
            NewsletterAdminAudit.objects.create(actor=request.user, action='campaign_test')
            return Response({'state': state}, headers={'Cache-Control': 'private, no-store'})
        if action in ('pause', 'resume', 'cancel', 'archive', 'duplicate'):
            with transaction.atomic():
                row = get_object_or_404(NewsletterCampaign.objects.select_for_update(), pk=pk)
                transitions = {'pause': ('sending', 'paused'), 'resume': ('paused', 'sending'),
                               'cancel': (('sending', 'paused'), 'cancelled'), 'archive': ('draft', 'archived')}
                if action == 'duplicate':
                    copy = NewsletterCampaign.objects.create(title=row.title, subject=row.subject, preview_text=row.preview_text,
                        body=row.body, rich_body=row.rich_body, cover_asset_id=row.cover_asset_id, cover_alt=row.cover_alt)
                    from .newsletter_rendering import sync_campaign_media
                    sync_campaign_media(copy)
                    return Response({'id': copy.pk}, status=201, headers={'Cache-Control': 'private, no-store'})
                allowed, target = transitions[action]
                if row.status not in ((allowed,) if isinstance(allowed, str) else allowed):
                    return Response({'error': 'Invalid campaign state.'}, status=409)
                row.status = target
                row.save(update_fields=['status', 'updated_at'])
                if action == 'cancel':
                    from .newsletter_campaigns import cancel_outstanding
                    cancel_outstanding(row)
                if action == 'resume':
                    from .newsletter_campaigns import recalculate_campaign
                    recalculate_campaign(row.pk)
            return Response({'status': target}, headers={'Cache-Control': 'private, no-store'})
        return Response({'error': 'Invalid action.'}, status=400)


@extend_schema(exclude=True)
class NewsletterCampaignDeliveriesView(ProtectedView):
    def get(self, request, pk):
        get_object_or_404(NewsletterCampaign, pk=pk)
        from .newsletter_campaigns import delivery_details
        return Response({'results': delivery_details(pk)}, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class NewsletterOutboxView(ProtectedView):
    def get(self, request):
        return Response({'counts': status_counts()}, headers={'Cache-Control': 'private, no-store'})


NO_STORE = {'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow'}

CONFIG_INSTRUCTIONS = {
    'disabled': 'Set NEWSLETTER_ENABLED=true to allow the public form and delivery.',
    'provider_key_missing': 'Configure RESEND_API_KEY in the deployment environment.',
    'from_email_invalid': 'Set DEFAULT_FROM_EMAIL to a verified sender address.',
    'site_url_invalid': 'Set NEWSLETTER_SITE_URL to an HTTPS public origin.',
    'privacy_url_invalid': 'Set NEWSLETTER_PRIVACY_URL to an approved HTTPS privacy policy.',
    'privacy_version_missing': 'Set NEWSLETTER_PRIVACY_POLICY_VERSION to the approved policy version.',
    'sender_name_missing': 'Set NEWSLETTER_SENDER_NAME to the approved sender identity.',
    'mailing_address_missing': 'Set NEWSLETTER_MAILING_ADDRESS to the approved postal address.',
}


@extend_schema(exclude=True)
class NewsletterOverviewView(ProtectedView):
    """Real aggregates for the newsletter workspace. No value is estimated or invented."""

    def get(self, request):
        from .newsletter_campaigns import manual_retry_allowed
        subscribers = dict(NewsletterSubscriber.objects.values_list('status').annotate(total=Count('pk')))
        deliveries = dict(NewsletterDelivery.objects.values_list('state').annotate(total=Count('pk')))
        campaigns = dict(NewsletterCampaign.objects.values_list('status').annotate(total=Count('pk')))
        growth = list(NewsletterSubscriber.objects.annotate(month=TruncMonth('created_at')).values('month')
                      .annotate(total=Count('pk')).order_by('month')[:24])
        cumulative = 0
        growth_series = []
        for point in growth:
            cumulative += point['total']
            growth_series.append({'month': point['month'], 'new': point['total'], 'total': cumulative})
        recent = []
        for row in NewsletterCampaign.objects.order_by('-updated_at', '-pk')[:8]:
            states = dict(row.deliveries.values_list('state').annotate(total=Count('pk')))
            recent.append({'id': row.pk, 'title': row.title, 'subject': row.subject, 'status': row.status,
                           'updated_at': row.updated_at, 'recipients': sum(states.values()),
                           'accepted': states.get('accepted', 0), 'failed': states.get('failed', 0),
                           'uncertain': states.get('uncertain', 0)})
        retryable = sum(1 for row in NewsletterDelivery.objects.filter(state='failed', failure_class='provider_rejected')
                        if manual_retry_allowed(row)[0])
        return Response({
            'subscribers': {
                'total': sum(subscribers.values()), 'confirmed': subscribers.get('confirmed', 0),
                'pending': subscribers.get('pending', 0), 'unsubscribed': subscribers.get('unsubscribed', 0),
                'suppressed': NewsletterSuppression.objects.count(),
            },
            'growth': growth_series,
            'campaigns': {'total': sum(campaigns.values()), 'by_status': campaigns, 'recent': recent},
            'deliveries': {
                'total': sum(deliveries.values()),
                'provider_accepted': deliveries.get('accepted', 0),
                'in_progress': sum(deliveries.get(state, 0) for state in ('pending', 'processing', 'retry_scheduled')),
                'failed': deliveries.get('failed', 0), 'uncertain': deliveries.get('uncertain', 0),
                'skipped': deliveries.get('skipped', 0), 'cancelled': deliveries.get('cancelled', 0),
                'retryable': retryable,
            },
            'outbox': status_counts(),
            'generated_at': timezone.now(),
            'note': 'Provider acceptance confirms the provider received the message; it does not confirm inbox delivery.',
        }, headers=NO_STORE)


@extend_schema(exclude=True)
class NewsletterSuppressionsView(ProtectedView):
    def get(self, request):
        rows = NewsletterSuppression.objects.all()
        search = request.query_params.get('search', '').strip()[:254]
        reason = request.query_params.get('reason', '')
        if search:
            rows = rows.filter(email__icontains=search)
        if reason in ('unsubscribe', 'admin', 'privacy'):
            rows = rows.filter(reason=reason)
        rows = rows.order_by('-updated_at', '-pk')
        paginator = Paginator(rows, 25)
        try:
            page = paginator.page(request.query_params.get('page', '1'))
        except (EmptyPage, ValueError):
            return Response({'error': 'Invalid page.'}, status=400, headers=NO_STORE)
        return Response({
            'results': list(page.object_list.values('id', 'email', 'reason', 'created_at', 'updated_at')),
            'page': page.number, 'pages': paginator.num_pages, 'filtered_count': paginator.count,
            'counts': dict(NewsletterSuppression.objects.values_list('reason').annotate(total=Count('pk'))),
        }, headers=NO_STORE)

    def post(self, request):
        email = serializers.EmailField(max_length=254).run_validation(request.data.get('email')).strip().lower()
        if request.data.get('confirm') is not True:
            return Response({'error': 'Confirmation required.'}, status=400, headers=NO_STORE)
        with transaction.atomic():
            suppression, created = NewsletterSuppression.objects.get_or_create(email=email,
                                                                               defaults={'reason': 'admin'})
            if not created and suppression.reason == 'admin':
                return Response({'ok': True, 'already_suppressed': True}, headers=NO_STORE)
            subscriber = NewsletterSubscriber.objects.filter(email__iexact=email).first()
            if subscriber:
                subscriber.status = 'unsubscribed'
                subscriber.unsubscribed_at = timezone.now()
                subscriber.save(update_fields=['status', 'unsubscribed_at', 'updated_at'])
                subscriber.tokens.filter(used_at__isnull=True).update(used_at=timezone.now())
                NewsletterConsentEvent.objects.create(subscriber=subscriber, event='suppressed',
                    privacy_policy_version=subscriber.privacy_policy_version)
            NewsletterAdminAudit.objects.create(actor=request.user, action='suppression_add')
        return Response({'ok': True}, headers=NO_STORE)


@extend_schema(exclude=True)
class NewsletterSuppressionDetailView(ProtectedView):
    def delete(self, request, pk):
        if request.data.get('confirm') is not True:
            return Response({'error': 'Confirmation required.'}, status=400, headers=NO_STORE)
        with transaction.atomic():
            row = get_object_or_404(NewsletterSuppression.objects.select_for_update(), pk=pk)
            if row.reason != 'admin':
                return Response({'error': 'Only administrator suppressions can be removed here. '
                                          'Unsubscribe and privacy suppressions protect recipient consent.'},
                                status=409, headers=NO_STORE)
            row.delete()
            NewsletterAdminAudit.objects.create(actor=request.user, action='suppression_remove')
        return Response(status=204, headers=NO_STORE)


@extend_schema(exclude=True)
class NewsletterConfigView(ProtectedView):
    """Configuration status only; never returns values, keys or addresses."""

    def get(self, request):
        from .newsletter_config import campaigns_configured, config_errors, configured
        errors = config_errors()
        warnings = []
        uncertain = NewsletterDelivery.objects.filter(state='uncertain').count()
        uncertain_tests = NewsletterTestDelivery.objects.filter(state='uncertain').count()
        outbox_uncertain = NewsletterOutboxMessage.objects.filter(state='uncertain').count()
        if uncertain or uncertain_tests or outbox_uncertain:
            warnings.append('Some outcomes are uncertain. They were not retried automatically; investigate before sending again.')
        if NewsletterDelivery.objects.filter(state='processing', lease_until__lt=timezone.now()).exists():
            warnings.append('At least one delivery lease has expired and needs review.')
        if NewsletterOutboxMessage.objects.filter(state='pending').exists():
            warnings.append('Transactional emails are waiting for the bounded outbox worker.')
        if not configured():
            warnings.append('Newsletter delivery is disabled until every configuration requirement is met.')
        return Response({
            'subscription_available': configured(),
            'campaigns_available': campaigns_configured(),
            'outbox_available': configured(),
            'test_send_available': bool(campaigns_configured() and getattr(settings, 'NEWSLETTER_TEST_SEND_ENABLED', False)),
            'provider_key_present': bool(getattr(settings, 'RESEND_API_KEY', '')),
            'sender_configured': bool(not {'from_email_invalid', 'sender_name_missing', 'mailing_address_missing'} & set(errors)),
            'privacy_configured': bool(not {'privacy_url_invalid', 'privacy_version_missing'} & set(errors)),
            'errors': errors,
            'instructions': [CONFIG_INSTRUCTIONS[code] for code in errors if code in CONFIG_INSTRUCTIONS],
            'warnings': warnings,
        }, headers=NO_STORE)


@extend_schema(exclude=True)
class NewsletterDeliveriesView(ProtectedView):
    def get(self, request):
        from .newsletter_campaigns import manual_retry_allowed
        rows = NewsletterDelivery.objects.select_related('campaign', 'subscriber').all()
        search = request.query_params.get('search', '').strip()[:254]
        state = request.query_params.get('state', '')
        campaign = request.query_params.get('campaign', '')
        if search:
            rows = rows.filter(Q(subscriber__email__icontains=search) | Q(provider_id__icontains=search))
        if state in ('accepted', 'failed', 'uncertain', 'skipped', 'pending', 'processing', 'retry_scheduled',
                     'cancelled', 'sent'):
            rows = rows.filter(state=state)
        if campaign.isdigit():
            rows = rows.filter(campaign_id=int(campaign))
        rows = rows.order_by('-created_at', '-pk')
        paginator = Paginator(rows, 25)
        try:
            page = paginator.page(request.query_params.get('page', '1'))
        except (EmptyPage, ValueError):
            return Response({'error': 'Invalid page.'}, status=400, headers=NO_STORE)
        results = []
        for row in page.object_list:
            allowed, reason = manual_retry_allowed(row)
            results.append({
                'id': row.pk, 'campaign_id': row.campaign_id, 'campaign_title': row.campaign.title,
                'campaign_status': row.campaign.status,
                'subscriber_email': row.subscriber.email, 'state': row.state, 'attempts': row.attempts,
                'attempted_at': row.attempted_at, 'sent_at': row.sent_at, 'next_retry_at': row.next_retry_at,
                'failure_class': row.failure_class, 'provider_status': row.provider_status,
                'provider_id': row.provider_id, 'retry_allowed': allowed, 'retry_reason': reason,
                'attempt_log': list(row.attempt_log.order_by('-started_at').values('started_at', 'finished_at',
                    'outcome', 'failure_class', 'provider_status', 'provider_id', 'next_retry_at')),
            })
        return Response({
            'results': results, 'page': page.number, 'pages': paginator.num_pages,
            'filtered_count': paginator.count,
            'counts': dict(NewsletterDelivery.objects.values_list('state').annotate(total=Count('pk'))),
            'campaigns': list(NewsletterCampaign.objects.order_by('-updated_at').values('id', 'title')[:100]),
        }, headers=NO_STORE)


@extend_schema(exclude=True)
class NewsletterDeliveryRetryView(ProtectedView):
    def post(self, request, pk):
        if request.data.get('confirm') is not True:
            return Response({'error': 'Confirmation required.'}, status=400, headers=NO_STORE)
        from .newsletter_campaigns import queue_manual_retry
        with transaction.atomic():
            row = get_object_or_404(NewsletterDelivery.objects.select_for_update(), pk=pk)
            queued, reason = queue_manual_retry(row)
            if queued:
                NewsletterAdminAudit.objects.create(actor=request.user, action='delivery_retry')
        if not queued:
            return Response({'error': reason}, status=409, headers=NO_STORE)
        return Response({'ok': True, 'message': reason}, headers=NO_STORE)
