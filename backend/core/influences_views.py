from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .content_views import Conflict
from .delete_services import delete_permanently, permanent_requested
from .models import ContentAudit, Influence, Service, SiteProfile, SiteSettings

MODELS = {'influences': Influence, 'services': Service}
PUBLIC_FIELDS = {'influences': ('name', 'slug', 'contribution', 'category', 'public_url', 'book_title', 'book_url', 'position'),
                 'services': ('name', 'slug', 'contribution', 'category', 'public_url', 'enquiry_url', 'available', 'position')}


class PublicInfluenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Influence
        fields = PUBLIC_FIELDS['influences']
        read_only_fields = fields


class PublicServiceSerializer(serializers.ModelSerializer):
    enquiry_url = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = PUBLIC_FIELDS['services']
        read_only_fields = fields

    @extend_schema_field(serializers.URLField(allow_blank=True))
    def get_enquiry_url(self, obj):
        return obj.enquiry_url if obj.available else ''


class PublicInfluenceListSerializer(serializers.Serializer):
    results = PublicInfluenceSerializer(many=True)


class PublicServiceListSerializer(serializers.Serializer):
    results = PublicServiceSerializer(many=True)


def public_data(model, serializer):
    profile = SiteProfile.public.first()
    if not profile or not SiteSettings.public.filter(profile=profile).exists():
        raise Http404
    items = model.public.filter(profile=profile).order_by('position', 'id')[:500]
    return Response({'results': serializer(items, many=True).data}, headers={'Cache-Control': 'no-store'})


class PublicInfluenceView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_influences_list', responses=PublicInfluenceListSerializer, tags=['influences'])
    def get(self, request):
        return public_data(Influence, PublicInfluenceSerializer)


class PublicServiceView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_services_list', responses=PublicServiceListSerializer, tags=['services'])
    def get(self, request):
        return public_data(Service, PublicServiceSerializer)


def serializer_for(kind):
    class AdminSerializer(serializers.ModelSerializer):
        class Meta:
            model = MODELS[kind]
            fields = ('id', 'profile') + PUBLIC_FIELDS[kind] + (('private_note',) if kind == 'influences' else ()) + (
                'status', 'approved', 'publish_at', 'revision')
            read_only_fields = ('id', 'revision')
    return AdminSerializer


def model_for(kind):
    if kind not in MODELS:
        raise Http404
    return MODELS[kind]


def persist(actor, serializer, item=None):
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
        raise ValidationError(exc.messages) from None
    item.save()
    ContentAudit.objects.create(actor=actor, profile=item.profile, event='updated', revision=item.revision,
                                entity_type=item._meta.model_name, entity_id=item.pk)
    return item


@extend_schema(exclude=True)
class EditorialAdminList(ProtectedView):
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
        return Response(cls(persist(request.user, serializer)).data, status=201,
                        headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class EditorialAdminDetail(ProtectedView):
    @transaction.atomic
    def patch(self, request, kind, pk):
        item = get_object_or_404(model_for(kind).objects.select_for_update(), pk=pk)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        cls = serializer_for(kind)
        serializer = cls(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(cls(persist(request.user, serializer, item)).data,
                        headers={'Cache-Control': 'private, no-store'})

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
        persist(request.user, serializer, item)
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})
