import json
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .models import ContactMessage, EnquiryType, SiteSettings, enquiry_label


class ContactThrottle(SimpleRateThrottle):
    scope = 'contact_submit'
    rate = '5/hour'

    def get_cache_key(self, request, view):
        # REMOTE_ADDR is not controlled by client-supplied forwarding headers.
        return self.cache_format % {'scope': self.scope, 'ident': request.META.get('REMOTE_ADDR', 'unknown')}


class ContactInputSerializer(serializers.Serializer):
    submission_key = serializers.UUIDField()
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField(max_length=254)
    subject = serializers.CharField(max_length=180)
    # One of the enquiry types the owner set up in the Studio.
    enquiry_type = serializers.SlugField(max_length=60, default=EnquiryType.OTHER)
    message = serializers.CharField(min_length=10, max_length=5000)
    consent = serializers.BooleanField()
    website = serializers.CharField(required=False, allow_blank=True, max_length=200, write_only=True)

    def validate_enquiry_type(self, value):
        if not EnquiryType.objects.filter(code=value).exists():
            raise ValidationError('Choose an enquiry type from the list.')
        return value

    def validate(self, attrs):
        if not attrs.get('consent'):
            raise ValidationError('Consent is required.')
        for key in ('name', 'email', 'subject'):
            if any(ord(char) < 32 or ord(char) == 127 for char in attrs[key]):
                raise ValidationError('Invalid contact details.')
        return attrs


class ContactAcceptedSerializer(serializers.Serializer):
    accepted = serializers.BooleanField()


class ContactAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ('id', 'name', 'email', 'subject', 'enquiry_type', 'message', 'consent', 'status', 'delivery_state',
                  'created_at', 'updated_at', 'delivery_attempted_at', 'delivered_at')
        read_only_fields = fields


def notify(message_id):
    """Claim one attempt, then perform provider I/O without holding a DB lock."""
    with transaction.atomic():
        item = ContactMessage.objects.select_for_update().get(pk=message_id)
        if item.delivery_state == 'sent':
            return
        if item.first_delivery_attempted_at and item.first_delivery_attempted_at < timezone.now() - timedelta(hours=23):
            return
        if item.delivery_state == 'sending' and item.delivery_attempted_at and item.delivery_attempted_at > timezone.now() - timedelta(minutes=2):
            return
        item.delivery_state = 'sending'
        item.delivery_attempted_at = timezone.now()
        if not item.first_delivery_attempted_at:
            item.first_delivery_attempted_at = item.delivery_attempted_at
        item.save(update_fields=['delivery_state', 'delivery_attempted_at', 'first_delivery_attempted_at', 'updated_at'])
    try:
        sender, receiver, key = settings.DEFAULT_FROM_EMAIL, notification_receiver(), settings.RESEND_API_KEY
        if not sender or not receiver or not key:
            raise ValueError('Provider not configured')
        validate_email(sender)
        validate_email(receiver)
        label = enquiry_label(item.enquiry_type)
        payload = {'from': sender, 'to': [receiver], 'reply_to': item.email,
                   'subject': f'[{label}] New enquiry from {item.name}',
                   'text': f'Name: {item.name}\nEmail: {item.email}\n\n{item.message}'}
        req = urllib.request.Request('https://api.resend.com/emails', method='POST',
            data=json.dumps(payload).encode(), headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json',
                                                       'Idempotency-Key': f'contact/{item.submission_key}'})
        with urllib.request.urlopen(req, timeout=10) as response:
            result = json.loads(response.read(4096))
        provider_id = result.get('id')
        if not isinstance(provider_id, str) or not provider_id or len(provider_id) > 200:
            raise ValueError('Invalid provider response')
        ContactMessage.objects.filter(pk=item.pk, delivery_state='sending').update(
            delivery_state='sent', delivery_id=provider_id, delivered_at=timezone.now())
    except Exception:
        # Never log provider responses, contact contents or addresses.
        ContactMessage.objects.filter(pk=item.pk, delivery_state='sending').update(delivery_state='failed')


def notification_receiver():
    """Phase R11: the address set in Studio › Settings › Site for the primary profile, else CONTACT_RECEIVER_EMAIL."""
    from .site_profile import primary_profile
    profile = primary_profile()
    chosen = SiteSettings.objects.filter(profile=profile).values_list('notification_email', flat=True).first() if profile else ''
    return chosen or settings.CONTACT_RECEIVER_EMAIL


class ContactSubmitView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ContactThrottle]

    @extend_schema(request=ContactInputSerializer, responses={202: ContactAcceptedSerializer}, tags=['contact'])
    def post(self, request):
        serializer = ContactInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        if values.pop('website', ''):
            return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})
        try:
            with transaction.atomic():
                item = ContactMessage.objects.create(**values)
        except IntegrityError:
            return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})
        notify(item.pk)
        return Response({'accepted': True}, status=202, headers={'Cache-Control': 'no-store'})


@extend_schema(exclude=True)
class ContactInboxView(ProtectedView):
    def get(self, request):
        items = ContactMessage.objects.order_by('-created_at', '-pk')[:100]
        return Response({'results': ContactAdminSerializer(items, many=True).data},
                        headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class ContactInboxDetailView(ProtectedView):
    def patch(self, request, pk):
        item = get_object_or_404(ContactMessage, pk=pk)
        status = request.data.get('status')
        if status not in ('read', 'unread', 'archived'):
            raise ValidationError('Invalid status.')
        item.status = status
        item.save(update_fields=['status', 'updated_at'])
        return Response(ContactAdminSerializer(item).data, headers={'Cache-Control': 'private, no-store'})

    def delete(self, request, pk):
        if request.data.get('confirm') is not True:
            raise ValidationError('Confirmation required.')
        item = get_object_or_404(ContactMessage, pk=pk)
        item.delete()
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class ContactRetryView(ProtectedView):
    def post(self, request, pk):
        item = get_object_or_404(ContactMessage, pk=pk)
        notify(item.pk)
        item.refresh_from_db()
        return Response(ContactAdminSerializer(item).data, headers={'Cache-Control': 'private, no-store'})
