from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from .auth_views import ProtectedView
from .middleware import error_body
from .media_services import (DuplicateMedia, MediaInUse, ProviderFailure, RevisionConflict, change_media_visibility,
                             delete_media, public_url, update_media_details, upload_media)
from .models import MediaAsset


class MediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    usage_count = serializers.SerializerMethodField()
    references = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = ('id', 'public_id', 'resource_type', 'width', 'height', 'format', 'size', 'alt', 'caption',
                  'credit', 'visibility', 'checksum', 'focal_x', 'focal_y', 'upload_status', 'revision', 'url', 'usage_count', 'references', 'created_at')
        read_only_fields = fields

    def get_url(self, obj):
        return public_url(obj)

    def get_usage_count(self, obj):
        usages = getattr(obj, '_prefetched_objects_cache', {}).get('usages')
        return len(usages) if usages is not None else obj.usages.count()

    def get_references(self, obj):
        usages = getattr(obj, '_prefetched_objects_cache', {}).get('usages')
        items = usages if usages is not None else obj.usages.all()[:20]
        refs = []
        for usage in list(items)[:20]:
            refs.append({
                'content_type': usage.content_type,
                'object_id': usage.object_id,
                'role': usage.role,
                'label': f"{usage.content_type} #{usage.object_id} ({usage.role})",
            })
        return refs


class UploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    alt = serializers.CharField(max_length=250)
    caption = serializers.CharField(max_length=500, required=False, allow_blank=True)
    credit = serializers.CharField(max_length=250, required=False, allow_blank=True)
    visibility = serializers.ChoiceField(choices=MediaAsset.Visibility.choices, default='public')
    focal_x = serializers.FloatField(min_value=0, max_value=1, default=0.5)
    focal_y = serializers.FloatField(min_value=0, max_value=1, default=0.5)


class MediaDetailPatchSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    alt = serializers.CharField(max_length=250)
    caption = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')
    credit = serializers.CharField(max_length=250, required=False, allow_blank=True, default='')
    focal_x = serializers.FloatField(min_value=0, max_value=1)
    focal_y = serializers.FloatField(min_value=0, max_value=1)

    def validate(self, attrs):
        # Explicitly disallow visibility changes here.
        if 'visibility' in self.initial_data:
            raise serializers.ValidationError({'visibility': ['Use POST /api/v1/admin/media/<id>/visibility to change visibility.']})
        return attrs


class MediaVisibilitySerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    visibility = serializers.ChoiceField(choices=MediaAsset.Visibility.choices)


class MediaConflict(APIException):
    status_code = 409
    default_code = 'media_conflict'
    default_detail = 'Asset already exists or is in use.'


class MediaUnavailable(APIException):
    status_code = 503
    default_code = 'provider_unavailable'
    default_detail = 'Media service is unavailable.'


@extend_schema(exclude=True)
class MediaListView(ProtectedView):
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        assets = MediaAsset.objects.order_by('-created_at', '-id').prefetch_related('usages')
        visibility = request.query_params.get('visibility')
        if visibility in ('public', 'private'):
            assets = assets.filter(visibility=visibility)
        search = request.query_params.get('search', '').strip()[:100]
        if search:
            assets = assets.filter(alt__icontains=search)
        try:
            page = int(request.query_params.get('page', '1'))
            page_size = int(request.query_params.get('page_size', '24'))
        except ValueError:
            raise ValidationError('Invalid pagination.')
        if page < 1 or page > 100000 or page_size < 1 or page_size > 100:
            raise ValidationError('Invalid pagination.')
        total = assets.count()
        start = (page - 1) * page_size
        end = start + page_size
        items = list(assets[start:end])
        response = Response({
            'results': MediaSerializer(items, many=True).data,
            'count': total,
            'page': page,
            'page_size': page_size,
            'has_more': end < total,
        })
        response['Cache-Control'] = 'private, no-store'
        return response

    def post(self, request):
        serializer = UploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        values['upload'] = values.pop('file')
        try:
            asset = upload_media(actor=request.user, **values)
        except DuplicateMedia as exc:
            # The editor can reuse the image that is already in the library instead of failing.
            existing = MediaAsset.objects.prefetch_related('usages').filter(
                checksum=exc.checksum, visibility=exc.visibility, upload_status='ready').first()
            if not existing:
                raise MediaConflict from None
            body = error_body('media_conflict', 'This image is already in the library.', request.request_id)
            body['existing'] = MediaSerializer(existing).data
            return Response(body, status=409, headers={'Cache-Control': 'private, no-store'})
        except ProviderFailure:
            raise MediaUnavailable from None
        except Exception as exc:
            from django.core.exceptions import ValidationError as DjangoValidationError
            if isinstance(exc, DjangoValidationError):
                raise ValidationError('Invalid image or metadata.') from None
            raise
        response = Response(MediaSerializer(asset).data, status=201)
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class MediaDetailView(ProtectedView):
    def patch(self, request, pk):
        from django.http import Http404
        serializer = MediaDetailPatchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        try:
            asset = update_media_details(actor=request.user, asset_id=pk, **values)
        except MediaAsset.DoesNotExist:
            raise Http404 from None
        except RevisionConflict:
            raise MediaConflict('This asset changed elsewhere. Reload before retrying.') from None
        except Exception as exc:
            from django.core.exceptions import ValidationError as DjangoValidationError
            if isinstance(exc, DjangoValidationError):
                raise ValidationError('Invalid image metadata.') from None
            raise
        asset = MediaAsset.objects.prefetch_related('usages').get(pk=asset.pk)
        return Response(MediaSerializer(asset).data, headers={'Cache-Control': 'private, no-store'})

    def delete(self, request, pk):
        from django.http import Http404
        try:
            delete_media(actor=request.user, asset_id=pk)
        except MediaAsset.DoesNotExist:
            raise Http404 from None
        except MediaInUse:
            raise MediaConflict from None
        except ProviderFailure:
            raise MediaUnavailable from None
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class MediaVisibilityView(ProtectedView):
    """Switch an asset between public (`upload`) and private (`authenticated`) delivery."""

    def post(self, request, pk):
        from django.core.exceptions import ValidationError as DjangoValidationError
        from django.http import Http404
        serializer = MediaVisibilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        try:
            asset = change_media_visibility(actor=request.user, asset_id=pk, **values)
        except MediaAsset.DoesNotExist:
            raise Http404 from None
        except RevisionConflict:
            raise MediaConflict('This asset changed elsewhere. Reload before retrying.') from None
        except ProviderFailure:
            raise MediaUnavailable from None
        except DjangoValidationError as exc:
            raise ValidationError(getattr(exc, "message_dict", exc.messages)) from None
        asset = MediaAsset.objects.prefetch_related('usages').get(pk=asset.pk)
        return Response(MediaSerializer(asset).data, headers={'Cache-Control': 'private, no-store'})

