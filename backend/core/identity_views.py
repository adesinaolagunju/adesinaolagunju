from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import IntegerField
from django.db.models.functions import Coalesce
from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .delete_services import delete_permanently, permanent_requested
from .errors import Conflict
from .content_services import RevisionConflict, create_related, update_related
from .media_services import public_url
from .models import ContentAudit, IdentitySection, MediaAsset, MediaUsage, SiteProfile, SiteSettings


class IdentityPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = IdentitySection
        fields = ('kind', 'slug', 'title', 'body', 'position', 'date_precision', 'year', 'month', 'day')
        read_only_fields = fields


class IdentityAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = IdentitySection
        fields = ('id', 'profile', 'kind', 'slug', 'title', 'body', 'position', 'is_private', 'source_note',
                  'date_precision', 'year', 'month', 'day', 'status', 'approved', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class PortraitSerializer(serializers.Serializer):
    url = serializers.URLField()
    alt = serializers.CharField()
    width = serializers.IntegerField()
    height = serializers.IntegerField()


class PublicIdentitySerializer(serializers.Serializer):
    display_name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    bio = serializers.CharField(allow_blank=True)
    portrait = PortraitSerializer(allow_null=True)
    sections = IdentityPublicSerializer(many=True)


def validate_instance(instance):
    try:
        instance.full_clean()
    except DjangoValidationError as exc:
        from .validation import normalize_validation_error
        raise ValidationError(normalize_validation_error(exc)['fields']) from None


def validate_publish_state(instance):
    """Reject published+approved sections with no publish time, which stay silently hidden."""
    if instance.status == 'published' and instance.approved and instance.publish_at is None:
        raise ValidationError({'publish_at': ['Published, approved sections need a publish time. Choose “Set publish time to now” or set a date.']})


def audit(actor, item, event):
    ContentAudit.objects.create(actor=actor, profile=item.profile, event=event, revision=item.revision,
                                entity_type='identitysection', entity_id=item.pk)


class PublicIdentityView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicIdentitySerializer)
    def get(self, request, slug):
        profile = SiteProfile.public.filter(slug=slug).first()
        if not profile or not SiteSettings.public.filter(profile=profile).exists():
            raise Http404
        sections = IdentitySection.public.filter(profile=profile)
        other = list(sections.exclude(kind='milestone').order_by('position', 'id'))
        milestones = list(sections.filter(kind='milestone').annotate(
            sort_year=Coalesce('year', 10000, output_field=IntegerField()),
            sort_month=Coalesce('month', 0, output_field=IntegerField()),
            sort_day=Coalesce('day', 0, output_field=IntegerField()),
        ).order_by('sort_year', 'sort_month', 'sort_day', 'position', 'id'))
        portrait = None
        usages = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait',
                                           asset__visibility='public', asset__upload_status='ready').select_related('asset').order_by('id')
        for usage in usages:
            url = public_url(usage.asset)
            if url:
                portrait = {'url': url, 'alt': usage.asset.alt, 'width': usage.asset.width, 'height': usage.asset.height}
                break
        data = {'display_name': profile.display_name, 'headline': profile.headline, 'bio': profile.bio,
                'portrait': portrait, 'sections': other + milestones}
        response = Response(PublicIdentitySerializer(data).data)
        response['Cache-Control'] = 'no-store'
        return response


@extend_schema(exclude=True)
class IdentityAdminList(ProtectedView):
    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10:
            raise ValidationError('A valid profile is required.')
        items = IdentitySection.objects.filter(profile_id=profile_id).order_by('kind', 'position', 'id')[:500]
        response = Response({'results': IdentityAdminSerializer(items, many=True).data})
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def post(self, request):
        serializer = IdentityAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        values['profile'] = SiteProfile.objects.select_for_update().get(pk=values['profile'].pk)
        item = IdentitySection(owner=request.user, **values)
        validate_instance(item)
        validate_publish_state(item)
        try:
            item.save()
        except Exception as exc:
            from django.db import IntegrityError
            if isinstance(exc, IntegrityError):
                raise ValidationError({'slug': ['This slug is already in use.']}) from None
            raise
        audit(request.user, item, 'created')
        return Response(IdentityAdminSerializer(item).data, status=201, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class IdentityAdminDetail(ProtectedView):
    def get(self, request, pk):
        item = IdentitySection.objects.filter(pk=pk).first()
        if not item:
            raise Http404
        return Response(IdentityAdminSerializer(item).data, headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def patch(self, request, pk):
        item = IdentitySection.objects.select_for_update().filter(pk=pk).first()
        if not item:
            raise Http404
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        if 'profile' in request.data or 'kind' in request.data:
            raise ValidationError('Profile and kind cannot be changed.')
        serializer = IdentityAdminSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        for key, value in serializer.validated_data.items():
            setattr(item, key, value)
        item.revision += 1
        validate_instance(item)
        validate_publish_state(item)
        try:
            item.save()
        except Exception as exc:
            from django.db import IntegrityError
            if isinstance(exc, IntegrityError):
                raise ValidationError({'slug': ['This slug is already in use.']}) from None
            raise
        audit(request.user, item, 'updated')
        return Response(IdentityAdminSerializer(item).data, headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def delete(self, request, pk):
        item = IdentitySection.objects.select_for_update().filter(pk=pk).first()
        if not item:
            raise Http404
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return Response(status=204, headers={'Cache-Control': 'private, no-store'})
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        item.status = 'archived'
        item.revision += 1
        item.save(update_fields=['status', 'revision', 'updated_at'])
        audit(request.user, item, 'archived')
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


class ReorderItemSerializer(serializers.Serializer):
    id = serializers.IntegerField(min_value=1)
    revision = serializers.IntegerField(min_value=1)


class ReorderSerializer(serializers.Serializer):
    profile = serializers.IntegerField(min_value=1)
    kind = serializers.ChoiceField(choices=IdentitySection.Kind.choices, required=False)
    items = ReorderItemSerializer(many=True, allow_empty=False, max_length=500, required=False)
    chapters = ReorderItemSerializer(many=True, allow_empty=False, max_length=500, required=False)

    def validate(self, attrs):
        items = attrs.get('items')
        chapters = attrs.get('chapters')
        if items is None and chapters is None:
            raise serializers.ValidationError({'items': ['This field is required.']})
        if items is None:
            attrs['items'] = chapters
            attrs['kind'] = attrs.get('kind') or 'chapter'
        if not attrs.get('kind'):
            raise serializers.ValidationError({'kind': ['This field is required.']})
        return attrs


@extend_schema(exclude=True)
class IdentityReorderView(ProtectedView):
    @transaction.atomic
    def post(self, request):
        serializer = ReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = serializer.validated_data['profile']
        kind = serializer.validated_data['kind']
        entries = serializer.validated_data['items']
        if not SiteProfile.objects.select_for_update().filter(pk=profile).exists():
            raise Http404
        items = list(IdentitySection.objects.select_for_update().filter(profile_id=profile, kind=kind).order_by('id'))
        by_id = {item.id: item for item in items}
        if len(entries) != len(items) or len({entry['id'] for entry in entries}) != len(items):
            raise Conflict
        if any(entry['id'] not in by_id or by_id[entry['id']].revision != entry['revision'] for entry in entries):
            raise Conflict
        for index, entry in enumerate(entries):
            item = by_id[entry['id']]
            if item.position != index:
                item.position = index
                item.revision += 1
                item.save(update_fields=['position', 'revision', 'updated_at'])
                audit(request.user, item, 'reordered')
        return Response({'ok': True}, headers={'Cache-Control': 'private, no-store'})


class PortraitUpdateSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    asset_id = serializers.IntegerField(min_value=1, allow_null=True)


@extend_schema(exclude=True)
class IdentityPortraitView(ProtectedView):
    @transaction.atomic
    def post(self, request, pk):
        serializer = PortraitUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = SiteProfile.objects.select_for_update().filter(pk=pk).first()
        if not profile:
            raise Http404
        if serializer.validated_data['expected_revision'] != profile.revision:
            raise Conflict
        asset_id = serializer.validated_data['asset_id']
        asset = None
        if asset_id is not None:
            asset = MediaAsset.objects.select_for_update().filter(pk=asset_id, visibility='public', upload_status='ready').first()
            if not asset:
                raise ValidationError('Choose a ready public image.')
        MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait').delete()
        if asset:
            MediaUsage.objects.create(asset=asset, content_type='core.siteprofile', object_id=profile.pk, role='portrait')
        profile.revision += 1
        profile.save(update_fields=['revision', 'updated_at'])
        ContentAudit.objects.create(actor=request.user, profile=profile, event='portrait_updated', revision=profile.revision,
                                    entity_type='profile', entity_id=profile.pk)
        return Response({'revision': profile.revision}, headers={'Cache-Control': 'private, no-store'})


import re

class SettingsInputSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1, allow_null=True)
    status = serializers.ChoiceField(choices=SiteSettings.Status.choices)
    approved = serializers.BooleanField()
    publish_at = serializers.DateTimeField(allow_null=True)
    show_social_links = serializers.BooleanField()
    show_resume = serializers.BooleanField(required=False, default=False)
    contact_email = serializers.EmailField(max_length=254, required=False, allow_blank=True, default='')
    show_contact_email = serializers.BooleanField(required=False, default=False)
    whatsapp_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    show_whatsapp = serializers.BooleanField(required=False, default=False)
    location = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    show_location = serializers.BooleanField(required=False, default=False)

    def validate_whatsapp_number(self, value):
        value = (value or '').strip()
        if value and not re.fullmatch(r'\+?\d{8,15}', value):
            raise serializers.ValidationError('Enter a valid WhatsApp number.')
        return value


def settings_data(item):
    if not item:
        return {'exists': False, 'revision': None, 'status': 'draft', 'approved': False,
                'publish_at': None, 'show_social_links': True, 'show_resume': False,
                'contact_email': '', 'show_contact_email': False,
                'whatsapp_number': '', 'show_whatsapp': False,
                'location': '', 'show_location': False}
    return {'exists': True, 'revision': item.revision, 'status': item.status, 'approved': item.approved,
            'publish_at': item.publish_at, 'show_social_links': item.show_social_links,
            'show_resume': item.show_resume,
            'contact_email': item.contact_email, 'show_contact_email': item.show_contact_email,
            'whatsapp_number': item.whatsapp_number, 'show_whatsapp': item.show_whatsapp,
            'location': item.location, 'show_location': item.show_location}


@extend_schema(exclude=True)
class IdentitySettingsView(ProtectedView):
    def get(self, request, pk):
        if not SiteProfile.objects.filter(pk=pk).exists():
            raise Http404
        return Response(settings_data(SiteSettings.objects.filter(profile_id=pk).first()),
                        headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request, pk):
        serializer = SettingsInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = SiteProfile.objects.select_for_update().filter(pk=pk).first()
        if not profile:
            raise Http404
        values = dict(serializer.validated_data)
        expected = values.pop('expected_revision')
        item = SiteSettings.objects.filter(profile=profile).first()
        try:
            if item:
                if expected is None:
                    raise Conflict
                item = update_related(model=SiteSettings, content_id=item.pk, expected_revision=expected,
                                      actor=request.user, changes=values)
            else:
                if expected is not None:
                    raise Conflict
                item = create_related(model=SiteSettings, profile=profile, actor=request.user, **values)
        except RevisionConflict:
            raise Conflict from None
        except DjangoValidationError as exc:
            from .validation import normalize_validation_error
            raise ValidationError(normalize_validation_error(exc)['fields']) from None
        return Response(settings_data(item), headers={'Cache-Control': 'private, no-store'})
