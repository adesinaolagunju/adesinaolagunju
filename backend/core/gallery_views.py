from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import F, Prefetch
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_field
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
from .models import Album, ContentAudit, GalleryEntry, MediaUsage, SiteSettings
from .portfolio_serializers import PublicMediaSerializer, media_payload


class GalleryTaxonomySerializer(serializers.ModelSerializer):
    class Meta:
        model = Album
        fields = ('id', 'profile', 'name', 'slug', 'description', 'position', 'status', 'publish_at', 'revision', 'cover')
        read_only_fields = ('id', 'revision')

    def validate_cover(self, asset):
        # A cover is shown publicly, so it must be a public, ready image (the same rule as the other covers).
        if asset is not None and (asset.visibility != 'public' or asset.upload_status != 'ready' or asset.resource_type != 'image'):
            raise serializers.ValidationError('Choose a ready public image for the album cover.')
        return asset


class GalleryEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = GalleryEntry
        fields = ('id', 'profile', 'asset', 'album', 'title', 'slug', 'caption', 'story',
                  'date_precision', 'date_year', 'date_month', 'date_day', 'location', 'credit',
                  'alt', 'featured', 'position', 'status', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class PublicGalleryEntrySerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    album = serializers.SerializerMethodField()
    width = serializers.IntegerField(source='asset.width')
    height = serializers.IntegerField(source='asset.height')

    class Meta:
        model = GalleryEntry
        fields = ('slug', 'title', 'caption', 'story', 'date_precision', 'date_year', 'date_month', 'date_day',
                  'location', 'credit', 'alt', 'featured', 'position', 'url', 'width', 'height',
                  'album')

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_url(self, obj):
        return public_url(obj.asset)

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_album(self, obj):
        item = getattr(obj, 'public_album', None) if hasattr(obj, 'public_album') else \
            Album.public.filter(pk=obj.album_id).first()
        return {'name': item.name, 'slug': item.slug} if item else None


class PublicGallerySerializer(serializers.Serializer):
    entries = PublicGalleryEntrySerializer(many=True)
    albums = serializers.ListField(child=serializers.DictField())


class PublicAlbumSerializer(serializers.ModelSerializer):
    cover = serializers.SerializerMethodField()
    photo_count = serializers.SerializerMethodField()

    class Meta:
        model = Album
        fields = ('slug', 'name', 'description', 'position', 'cover', 'photo_count')
        read_only_fields = fields

    @extend_schema_field(serializers.IntegerField())
    def get_photo_count(self, obj):
        # Only photos a visitor can see: published, due, and with a public ready image.
        return GalleryEntry.public.filter(album=obj, asset__visibility='public', asset__upload_status='ready').count()

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_cover(self, obj):
        asset = obj.cover
        if asset is None or asset.visibility != 'public' or asset.upload_status != 'ready' or asset.resource_type != 'image':
            return None
        return media_payload(asset)


class PublicAlbumDetailSerializer(serializers.Serializer):
    album = PublicAlbumSerializer()
    entries = PublicGalleryEntrySerializer(many=True)


def public_profile():
    profile = public_site_profile()
    if not profile:
        from django.http import Http404
        raise Http404
    return profile


def visible_entries(profile):
    """Public entries with taxonomy prefetched; visibility is enforced by each prefetch queryset."""
    return GalleryEntry.public.filter(profile=profile).select_related('asset').prefetch_related(
        Prefetch('album', queryset=Album.public.all(), to_attr='public_album'),
    ).order_by('-featured', 'position', 'id')


class PublicGalleryView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_gallery_list', responses=PublicGallerySerializer, tags=['gallery'])
    def get(self, request):
        profile = public_profile()
        all_entries = visible_entries(profile)
        entries = all_entries
        album = (request.query_params.get('album') or '')[:120]
        year = (request.query_params.get('year') or '')[:4]
        if album:
            entries = entries.filter(album__in=Album.public.filter(slug=album))
        if year:
            if not year.isdigit():
                raise ValidationError('Invalid year.')
            entries = entries.filter(date_year=int(year))
        data = {'entries': entries[:500],
                'albums': list(Album.public.filter(entries__in=all_entries).distinct().values('slug', 'name'))}
        return Response(PublicGallerySerializer(data).data, headers={'Cache-Control': 'no-store'})


class PublicAlbumListView(APIView):
    """Albums that hold at least one public, published photo."""
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_gallery_albums', responses=PublicAlbumSerializer(many=True), tags=['gallery'])
    def get(self, request):
        profile = public_profile()
        visible = GalleryEntry.public.filter(profile=profile)
        albums = Album.public.filter(profile=profile, entries__in=visible).distinct().order_by('position', 'name', 'id')
        return Response(PublicAlbumSerializer(albums, many=True).data, headers={'Cache-Control': 'no-store'})


class PublicAlbumDetailView(APIView):
    """One album with its published, public photos. Drafts, private and archived photos never appear."""
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_gallery_album', responses=PublicAlbumDetailSerializer, tags=['gallery'])
    def get(self, request, slug):
        profile = public_profile()
        album = get_object_or_404(Album.public.filter(profile=profile), slug=slug)
        entries = list(visible_entries(profile).filter(album=album)[:500])
        if not entries:
            raise Http404  # an album with no public photos is not published, like the list endpoint says
        data = {'album': album, 'entries': entries}
        return Response(PublicAlbumDetailSerializer(data).data, headers={'Cache-Control': 'no-store'})


class PublicGalleryDetailView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_gallery_detail', responses=PublicGalleryEntrySerializer, tags=['gallery'])
    def get(self, request, slug):
        item = get_object_or_404(visible_entries(public_profile()), slug=slug)
        return Response(PublicGalleryEntrySerializer(item).data, headers={'Cache-Control': 'no-store'})


def private(data, status=200):
    return Response(data, status=status, headers={'Cache-Control': 'private, no-store'})


def save_entry(actor, values, item=None):
    values = dict(values)
    if item:
        if values.get('profile', item.profile) != item.profile:
            raise ValidationError('Profile cannot be changed.')
        values.pop('profile', None)
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
    else:
        item = GalleryEntry(owner=actor, **values)
    if item.asset.upload_status != 'ready' or item.asset.resource_type != 'image':
        raise ValidationError('Choose a ready image.')
    if item.status == 'published' and item.asset.visibility != 'public':
        raise ValidationError('Make this photo public before publishing it.')
    try:
        item.full_clean()
    except DjangoValidationError as exc:
        raise ValidationError(getattr(exc, "message_dict", exc.messages)) from None
    item.save()
    MediaUsage.objects.filter(content_type='core.galleryentry', object_id=item.pk, role='image').exclude(asset=item.asset).delete()
    MediaUsage.objects.get_or_create(content_type='core.galleryentry', object_id=item.pk, role='image', asset=item.asset)
    ContentAudit.objects.create(actor=actor, profile=item.profile, event='updated', revision=item.revision,
                                entity_type='galleryentry', entity_id=item.pk)
    return item


@extend_schema(exclude=True)
class GalleryAdminEntries(ProtectedView):
    def get(self, request):
        items = GalleryEntry.objects.select_related('asset').order_by('position', 'id')[:500]
        return private({'results': GalleryEntrySerializer(items, many=True).data})

    @transaction.atomic
    def post(self, request):
        serializer = GalleryEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return private(GalleryEntrySerializer(save_entry(request.user, serializer.validated_data)).data, 201)


@extend_schema(exclude=True)
class GalleryAdminEntry(ProtectedView):
    @transaction.atomic
    def patch(self, request, pk):
        item = get_object_or_404(GalleryEntry.objects.select_for_update(), pk=pk)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        serializer = GalleryEntrySerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return private(GalleryEntrySerializer(save_entry(request.user, serializer.validated_data, item)).data)

    @transaction.atomic
    def delete(self, request, pk):
        item = get_object_or_404(GalleryEntry.objects.select_for_update(), pk=pk)
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return private(None, 204)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        save_entry(request.user, {'status': 'archived'}, item)
        return private(None, 204)


TAXONOMIES = {'albums': (Album, GalleryTaxonomySerializer)}


@extend_schema(exclude=True)
class GalleryAdminTaxonomy(ProtectedView):
    def get(self, request, kind):
        if kind not in TAXONOMIES:
            from django.http import Http404
            raise Http404
        model, serializer = TAXONOMIES[kind]
        return private({'results': serializer(model.objects.order_by('position', 'id')[:500], many=True).data})

    @transaction.atomic
    def post(self, request, kind):
        if kind not in TAXONOMIES:
            from django.http import Http404
            raise Http404
        model, cls = TAXONOMIES[kind]
        serializer = cls(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = model(owner=request.user, **serializer.validated_data)
        try:
            item.full_clean()
        except DjangoValidationError as exc:
            raise ValidationError(getattr(exc, "message_dict", exc.messages)) from None
        item.save()
        return private(cls(item).data, 201)


@extend_schema(exclude=True)
class GalleryAdminTaxonomyDetail(ProtectedView):
    @transaction.atomic
    def patch(self, request, kind, pk):
        if kind not in TAXONOMIES:
            from django.http import Http404
            raise Http404
        model, cls = TAXONOMIES[kind]
        item = get_object_or_404(model.objects.select_for_update(), pk=pk)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        serializer = cls(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        if values.get('profile', item.profile) != item.profile:
            raise ValidationError('Profile cannot be changed.')
        values.pop('profile', None)
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
        try:
            item.full_clean()
        except DjangoValidationError as exc:
            raise ValidationError(getattr(exc, "message_dict", exc.messages)) from None
        item.save()
        return private(cls(item).data)

    @transaction.atomic
    def delete(self, request, kind, pk):
        if kind not in TAXONOMIES:
            from django.http import Http404
            raise Http404
        model, _cls = TAXONOMIES[kind]
        item = get_object_or_404(model.objects.select_for_update(), pk=pk)
        if permanent_requested(request):
            if request.data.get('expected_revision') != item.revision:
                raise Conflict
            # Photos stay in the gallery and lose the album (the database would otherwise block the delete).
            GalleryEntry.objects.filter(album=item).update(album=None, revision=F('revision') + 1, updated_at=timezone.now())
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return private(None, 204)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        item.status = 'archived'
        item.revision += 1
        item.save(update_fields=['status', 'revision', 'updated_at'])
        ContentAudit.objects.create(actor=request.user, profile=item.profile, event='archived',
                                    revision=item.revision, entity_type=item._meta.model_name, entity_id=item.pk)
        return private(None, 204)


@extend_schema(exclude=True)
class GalleryAdminBatch(ProtectedView):
    @transaction.atomic
    def post(self, request, action):
        if action not in ('create', 'reorder', 'publish'):
            from django.http import Http404
            raise Http404
        items = request.data.get('items')
        if not isinstance(items, list) or not 1 <= len(items) <= 100:
            raise ValidationError('Supply between 1 and 100 items.')
        if action == 'create':
            results = []
            for data in items:
                serializer = GalleryEntrySerializer(data=data)
                serializer.is_valid(raise_exception=True)
                results.append(save_entry(request.user, serializer.validated_data))
            return private({'results': GalleryEntrySerializer(results, many=True).data}, 201)
        ids = [entry.get('id') for entry in items if isinstance(entry, dict)]
        if len(ids) != len(items) or len(set(ids)) != len(ids) or any(not isinstance(i, int) or isinstance(i, bool) for i in ids):
            raise ValidationError('Invalid item IDs.')
        locked = {item.pk: item for item in GalleryEntry.objects.select_for_update().filter(pk__in=ids).order_by('pk')}
        if len(locked) != len(ids):
            raise ValidationError('An item is unavailable.')
        for index, data in enumerate(items):
            item = locked[data['id']]
            if data.get('expected_revision') != item.revision:
                raise Conflict
            if action == 'reorder':
                save_entry(request.user, {'position': index}, item)
            else:
                if request.data.get('confirm') is not True:
                    raise ValidationError('Explicit confirmation is required.')
                # Publish now only when no time is set; a scheduled time is kept.
                save_entry(request.user, {'status': 'published', 'publish_at': item.publish_at or timezone.now()}, item)
        return private({'results': GalleryEntrySerializer([locked[i] for i in ids], many=True).data})
