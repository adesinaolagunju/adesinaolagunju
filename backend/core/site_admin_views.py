"""Phase R11 part 2: Studio › Settings › Site, and which profile the public site shows.

- ``GET  /api/v1/public/primary-profile``: ``{"slug": ...}`` of the published primary profile (404 when none). The
  frontend uses it when SITE_PROFILE_SLUG is not set.
- ``GET  /api/v1/admin/site``: every profile (primary first) with how much content it has, and the email settings.
- ``POST /api/v1/admin/site/profiles/<pk>/primary``: make a published profile the primary one.
- ``DELETE /api/v1/admin/site/profiles/<pk>``: delete a profile that is not the primary one, with everything in it.
  The owner types the profile's address name (slug) to confirm.
- ``PATCH /api/v1/admin/site/delivery``: where new contact messages are emailed.

Admin endpoints are owner-only (``ProtectedView``), never cached and excluded from the schema. Secrets never leave the
server: the email status says only whether sending is set up.
"""
from django.apps import apps
from django.conf import settings
from django.db import transaction
from django.db.models import ProtectedError, RestrictedError
from django.http import Http404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .career_tools_views import _private
from .errors import Conflict
from .models import (Article, ContentAudit, Credential, Experience, GalleryEntry, IdentitySection, MediaUsage, Project, SiteProfile,
                     SiteSettings)
from .site_profile import primary_profile, public_site_profile

CONTENT_COUNTS = (('jobs', Experience), ('credentials', Credential), ('case_studies', Project), ('articles', Article),
                  ('photos', GalleryEntry), ('profile_sections', IdentitySection))


def _problem(message, status=400):
    return _private({'error': message}, status=status)


@extend_schema(exclude=True)
class PublicPrimaryProfileView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        profile = public_site_profile()
        if not profile:
            raise Http404
        response = Response({'slug': profile.slug})
        response['Cache-Control'] = 'public, max-age=60'
        return response


def _mask(address):
    """"a•••@example.com": enough to recognise your own address without printing it in full."""
    if not address or '@' not in address:
        return ''
    name, domain = address.split('@', 1)
    return f'{name[:1]}•••@{domain}'


def delivery_state():
    profile = primary_profile()
    chosen = SiteSettings.objects.filter(profile=profile).values_list('notification_email', flat=True).first() if profile else ''
    fallback = getattr(settings, 'CONTACT_RECEIVER_EMAIL', '') or ''
    return {
        'notification_email': chosen or '',
        'environment_receiver': _mask(fallback),
        'receiver_source': 'studio' if chosen else 'environment' if fallback else 'none',
        'sending_configured': bool(getattr(settings, 'RESEND_API_KEY', '') and getattr(settings, 'DEFAULT_FROM_EMAIL', '')),
        'sender': getattr(settings, 'DEFAULT_FROM_EMAIL', '') or '',
        'has_settings': bool(profile and SiteSettings.objects.filter(profile=profile).exists()),
    }


def _profiles():
    now = timezone.now()
    rows = []
    for profile in SiteProfile.objects.order_by('-is_primary', 'pk'):
        counts = {name: model.objects.filter(profile=profile).count() for name, model in CONTENT_COUNTS}
        rows.append({
            'id': profile.pk, 'slug': profile.slug, 'display_name': profile.display_name, 'status': profile.status,
            'revision': profile.revision, 'is_primary': profile.is_primary, 'updated_at': profile.updated_at,
            'live': profile.status == 'published' and profile.publish_at is not None and profile.publish_at <= now,
            'counts': counts, 'total': sum(counts.values()),
        })
    return rows


@extend_schema(exclude=True)
class SiteAdminView(ProtectedView):
    def get(self, request):
        return _private({'profiles': _profiles(), 'delivery': delivery_state()})


class RevisionSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)


@extend_schema(exclude=True)
class SitePrimaryProfileView(ProtectedView):
    @transaction.atomic
    def post(self, request, pk):
        values = RevisionSerializer(data=request.data)
        values.is_valid(raise_exception=True)
        profile = SiteProfile.objects.select_for_update().filter(pk=pk).first()
        if not profile:
            raise Http404
        if profile.revision != values.validated_data['expected_revision']:
            raise Conflict
        if profile.is_primary:
            return _private({'profiles': _profiles()})
        if not (profile.status == 'published' and profile.publish_at and profile.publish_at <= timezone.now()):
            # A draft primary profile would take the public site offline.
            return _problem('Publish this profile first: your site would show nothing while its primary profile is a draft.')
        SiteProfile.objects.filter(is_primary=True).update(is_primary=False)
        SiteProfile.objects.filter(pk=profile.pk).update(is_primary=True)
        ContentAudit.objects.create(actor=request.user, profile=profile, event='made-primary', revision=profile.revision,
                                    entity_type='siteprofile', entity_id=profile.pk)
        return _private({'profiles': _profiles()})


class DeleteProfileSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    confirm_slug = serializers.CharField(max_length=120)


def _profile_models():
    """Models with a direct ``profile`` link. Their children (project sections, article revisions and so on) go with them."""
    return [model for model in apps.get_app_config('core').get_models()
            if any(field.name == 'profile' and field.related_model is SiteProfile for field in model._meta.fields)]


def delete_profile(profile):
    """Delete a profile and everything in it, inside the caller's transaction. Some links protect their target (a job
    protects its organisation, a skill its group), so models are deleted in rounds until nothing protects anything.
    Media files stay in the library; only their uses by this profile's content are removed."""
    remaining = _profile_models()
    for model in remaining + [SiteProfile]:
        ids = list(model.objects.filter(**({'pk': profile.pk} if model is SiteProfile else {'profile': profile})).values_list('pk', flat=True))
        if ids:
            MediaUsage.objects.filter(content_type=model._meta.label_lower, object_id__in=ids).delete()
    removed = 0
    for _ in range(len(remaining) + 1):
        progress = False
        for model in list(remaining):
            try:
                with transaction.atomic():
                    count, _detail = model.objects.filter(profile=profile).delete()
            except (ProtectedError, RestrictedError):
                continue
            removed += count
            remaining.remove(model)
            progress = True
        if not remaining or not progress:
            break
    if remaining:
        raise RuntimeError('Profile content could not be deleted: ' + ', '.join(model.__name__ for model in remaining))
    profile.delete()
    return removed


@extend_schema(exclude=True)
class SiteProfileDeleteView(ProtectedView):
    @transaction.atomic
    def delete(self, request, pk):
        values = DeleteProfileSerializer(data=request.data)
        values.is_valid(raise_exception=True)
        profile = SiteProfile.objects.select_for_update().filter(pk=pk).first()
        if not profile:
            raise Http404
        if profile.revision != values.validated_data['expected_revision']:
            raise Conflict
        if profile.is_primary:
            return _problem('This is the primary profile, which your site shows. Make another profile primary first.')
        if values.validated_data['confirm_slug'].strip() != profile.slug:
            return _problem(f'Type “{profile.slug}” to confirm.')
        try:
            removed = delete_profile(profile)
        except RuntimeError:
            transaction.set_rollback(True)
            return _problem('This profile could not be deleted. Nothing was removed.', status=409)
        return _private({'deleted': True, 'items_removed': removed, 'profiles': _profiles()})


class DeliverySerializer(serializers.Serializer):
    notification_email = serializers.EmailField(max_length=254, allow_blank=True)


@extend_schema(exclude=True)
class SiteDeliveryView(ProtectedView):
    @transaction.atomic
    def patch(self, request):
        values = DeliverySerializer(data=request.data)
        if not values.is_valid():
            return _problem('Enter an email address such as you@example.com, or leave it empty.')
        profile = primary_profile()
        site = SiteSettings.objects.select_for_update().filter(profile=profile).first() if profile else None
        if not site:
            return _problem('Set up your contact settings first (Studio › Profile › Contact & Display).')
        site.notification_email = values.validated_data['notification_email'].strip()
        site.save(update_fields=['notification_email', 'updated_at'])
        return _private({'delivery': delivery_state()})
