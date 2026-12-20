from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .site_profile import public_site_profile
from .auth_views import ProtectedView
from .content_views import Conflict
from .delete_services import delete_permanently, permanent_requested
from .media_services import public_url
from .models import (ContentAudit, Initiative, MediaAppearance, MediaUsage, Programme, SiteSettings,
                     SpeakingEvent, TeachingResource)

RESOURCES = {'initiatives': Initiative, 'programmes': Programme, 'teaching': TeachingResource,
             'speaking': SpeakingEvent, 'media': MediaAppearance}
COMMON = ('id', 'profile', 'title', 'slug', 'description', 'start_date', 'end_date', 'public_url', 'image',
          'video_id', 'video_rights_approved', 'attachment', 'attachment_rights_approved', 'metric_label',
          'metric_value', 'metric_verified', 'position', 'status', 'publish_at', 'revision')
EXTRA = {'initiatives': ('stage',), 'programmes': ('initiative', 'launch_date', 'duration_weeks', 'areas', 'certificates'),
         'teaching': ('programme',), 'speaking': ('location',), 'media': ('outlet',)}


def serializer_for(kind):
    class ContentSerializer(serializers.ModelSerializer):
        class Meta:
            model = RESOURCES[kind]
            fields = COMMON + EXTRA[kind]
            read_only_fields = ('id', 'revision')
    return ContentSerializer


def public_item(item, kind):
    image = public_url(item.image) if item.image_id else None
    attachment = public_url(item.attachment) if item.attachment_id and item.attachment_rights_approved else None
    data = {'title': item.title, 'slug': item.slug, 'description': item.description,
            'start_date': item.start_date, 'end_date': item.end_date, 'public_url': item.public_url,
            'image': {'url': image, 'alt': item.image.alt, 'width': item.image.width, 'height': item.image.height}
            if image else None, 'video_id': item.video_id if item.video_rights_approved else '',
            'attachment_url': attachment, 'metric': {'label': item.metric_label, 'value': item.metric_value}
            if item.metric_verified and item.metric_label and item.metric_value else None}
    if kind == 'programmes':
        data.update({'launch_date': item.launch_date, 'duration_weeks': item.duration_weeks,
                     'areas': item.areas, 'certificates': item.certificates,
                     # The published initiative this programme belongs to (its slug and title), or None.
                     'initiative': Initiative.public.filter(pk=item.initiative_id).values('slug', 'title').first()
                     if item.initiative_id else None})
    if kind == 'initiatives':
        data['stage'] = item.stage
    if kind == 'speaking':
        data['location'] = item.location
    if kind == 'media':
        data['outlet'] = item.outlet
    return data


class PublicProfessionalList(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(exclude=True)
    def get(self, request, kind):
        if kind not in RESOURCES:
            raise Http404
        profile = public_site_profile()
        if not profile:
            raise Http404
        items = RESOURCES[kind].public.filter(profile=profile).select_related('image', 'attachment').order_by('position', '-start_date', 'id')[:500]
        return Response({'results': [public_item(item, kind) for item in items]}, headers={'Cache-Control': 'no-store'})


def save_content(actor, serializer, item=None):
    values = dict(serializer.validated_data)
    if item:
        if values.get('profile', item.profile) != item.profile:
            raise ValidationError('Profile cannot be changed.')
        values.pop('profile', None)
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
    else:
        item = serializer.Meta.model(owner=actor, **values)
    try:
        item.full_clean()
    except DjangoValidationError as exc:
        raise ValidationError(getattr(exc, "message_dict", exc.messages)) from None
    item.save()
    for role in ('image', 'attachment'):
        asset = getattr(item, role)
        MediaUsage.objects.filter(content_type=item._meta.label_lower, object_id=item.pk, role=role).exclude(asset=asset).delete()
        if asset:
            MediaUsage.objects.get_or_create(content_type=item._meta.label_lower, object_id=item.pk, role=role, asset=asset)
    ContentAudit.objects.create(actor=actor, profile=item.profile, event='updated', revision=item.revision,
                                entity_type=item._meta.model_name, entity_id=item.pk)
    return item


def model_for(kind):
    if kind not in RESOURCES:
        raise Http404
    return RESOURCES[kind]


@extend_schema(exclude=True)
class ProfessionalAdminList(ProtectedView):
    def get(self, request, kind):
        model = model_for(kind)
        return Response({'results': serializer_for(kind)(model.objects.order_by('position', 'id')[:500], many=True).data},
                        headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request, kind):
        model_for(kind)
        cls = serializer_for(kind)
        serializer = cls(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = save_content(request.user, serializer)
        return Response(cls(item).data, status=201, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class ProfessionalAdminDetail(ProtectedView):
    @transaction.atomic
    def patch(self, request, kind, pk):
        item = get_object_or_404(model_for(kind).objects.select_for_update(), pk=pk)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        cls = serializer_for(kind)
        serializer = cls(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        item = save_content(request.user, serializer, item)
        return Response(cls(item).data, headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def delete(self, request, kind, pk):
        item = get_object_or_404(model_for(kind).objects.select_for_update(), pk=pk)
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return Response(status=204, headers={'Cache-Control': 'private, no-store'})
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        cls = serializer_for(kind)
        serializer = cls(item, data={'status': 'archived'}, partial=True)
        serializer.is_valid(raise_exception=True)
        save_content(request.user, serializer, item)
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})
