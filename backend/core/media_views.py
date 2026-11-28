from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from .auth_views import ProtectedView
from .media_services import DuplicateMedia, MediaInUse, ProviderFailure, delete_media, public_url, upload_media
from .models import MediaAsset


class MediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    usage_count = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = ('id', 'public_id', 'resource_type', 'width', 'height', 'format', 'size', 'alt', 'caption',
                  'credit', 'visibility', 'checksum', 'focal_x', 'focal_y', 'upload_status', 'url', 'usage_count', 'created_at')
        read_only_fields = fields

    def get_url(self, obj):
        return public_url(obj)

    def get_usage_count(self, obj):
        return obj.usages.count()


class UploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    alt = serializers.CharField(max_length=250)
    caption = serializers.CharField(max_length=500, required=False, allow_blank=True)
    credit = serializers.CharField(max_length=250, required=False, allow_blank=True)
    visibility = serializers.ChoiceField(choices=MediaAsset.Visibility.choices, default='private')
    focal_x = serializers.FloatField(min_value=0, max_value=1, default=0.5)
    focal_y = serializers.FloatField(min_value=0, max_value=1, default=0.5)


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
        assets = MediaAsset.objects.order_by('-created_at').prefetch_related('usages')
        visibility = request.query_params.get('visibility')
        if visibility in ('public', 'private'):
            assets = assets.filter(visibility=visibility)
        search = request.query_params.get('search', '').strip()[:100]
        if search:
            assets = assets.filter(alt__icontains=search)
        response = Response({'results': MediaSerializer(assets[:100], many=True).data})
        response['Cache-Control'] = 'private, no-store'
        return response

    def post(self, request):
        serializer = UploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        values['upload'] = values.pop('file')
        try:
            asset = upload_media(actor=request.user, **values)
        except DuplicateMedia:
            raise MediaConflict from None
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
