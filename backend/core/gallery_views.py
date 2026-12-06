from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .content_views import Conflict
from .delete_services import delete_permanently, permanent_requested
from .media_services import public_url
from .models import Album, ContentAudit, GalleryCategory, GalleryEntry, GalleryTag, MediaUsage, SiteProfile, SiteSettings


class GalleryTaxonomySerializer(serializers.ModelSerializer):
    class Meta:
        model = Album
        fields = ('id', 'profile', 'name', 'slug', 'position', 'status', 'approved', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class GalleryCategorySerializer(GalleryTaxonomySerializer):
    class Meta(GalleryTaxonomySerializer.Meta):
        model = GalleryCategory


class GalleryTagSerializer(GalleryTaxonomySerializer):
    class Meta(GalleryTaxonomySerializer.Meta):
        model = GalleryTag


class GalleryEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = GalleryEntry
        fields = ('id', 'profile', 'asset', 'album', 'category', 'tags', 'title', 'slug', 'caption', 'story',
                  'date_precision', 'date_year', 'date_month', 'date_day', 'location', 'credit', 'consent',
                  'alt', 'featured', 'position', 'status', 'approved', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class PublicGalleryEntrySerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    album = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    tags = serializers.SerializerMethodField()
    width = serializers.IntegerField(source='asset.width')
    height = serializers.IntegerField(source='asset.height')

    class Meta:
        model = GalleryEntry
        fields = ('slug', 'title', 'caption', 'story', 'date_precision', 'date_year', 'date_month', 'date_day',
                  'location', 'credit', 'alt', 'featured', 'position', 'url', 'width', 'height',
                  'album', 'category', 'tags')

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_url(self, obj):
        return public_url(obj.asset)

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_album(self, obj):
        item = getattr(obj, 'public_album', None) if hasattr(obj, 'public_album') else \
            Album.public.filter(pk=obj.album_id).first()
        return {'name': item.name, 'slug': item.slug} if item else None

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_category(self, obj):
        item = getattr(obj, 'public_category', None) if hasattr(obj, 'public_category') else \
            GalleryCategory.public.filter(pk=obj.category_id).first()
        return {'name': item.name, 'slug': item.slug} if item else None

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_tags(self, obj):
        if hasattr(obj, 'public_tags'):
            return [{'name': item.name, 'slug': item.slug} for item in obj.public_tags]
        return list(GalleryTag.public.filter(entries=obj).values('name', 'slug'))


class PublicGallerySerializer(serializers.Serializer):
    entries = PublicGalleryEntrySerializer(many=True)
    categories = serializers.ListField(child=serializers.DictField())
    albums = serializers.ListField(child=serializers.DictField())


def public_profile():
    profile = SiteProfile.public.first()
    if not profile or not SiteSettings.public.filter(profile=profile).exists():
        from django.http import Http404
        raise Http404
    return profile


def visible_entries(profile):
    """Public entries with taxonomy prefetched; visibility is enforced by each prefetch queryset."""
    return GalleryEntry.public.filter(profile=profile).select_related('asset').prefetch_related(
        Prefetch('album', queryset=Album.public.all(), to_attr='public_album'),
        Prefetch('category', queryset=GalleryCategory.public.all(), to_attr='public_category'),
        Prefetch('tags', queryset=GalleryTag.public.order_by('name', 'id'), to_attr='public_tags'),
    ).order_by('-featured', 'position', 'id')


class PublicGalleryView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_gallery_list', responses=PublicGallerySerializer, tags=['gallery'])
    def get(self, request):
        profile = public_profile()
        all_entries = visible_entries(profile)
        entries = all_entries
        category = (request.query_params.get('category') or '')[:120]
        album = (request.query_params.get('album') or '')[:120]
        year = (request.query_params.get('year') or '')[:4]
        if category:
            entries = entries.filter(category__in=GalleryCategory.public.filter(slug=category))
        if album:
            entries = entries.filter(album__in=Album.public.filter(slug=album))
        if year:
            if not year.isdigit():
                raise ValidationError('Invalid year.')
            entries = entries.filter(date_year=int(year))
        data = {'entries': entries[:500],
                'categories': list(GalleryCategory.public.filter(entries__in=all_entries).distinct().values('slug', 'name')),
                'albums': list(Album.public.filter(entries__in=all_entries).distinct().values('slug', 'name'))}
        return Response(PublicGallerySerializer(data).data, headers={'Cache-Control': 'no-store'})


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
    tags = values.pop('tags', None)
    if item:
        if values.get('profile', item.profile) != item.profile:
            raise ValidationError('Profile cannot be changed.')
        values.pop('profile', None)
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
    else:
        item = GalleryEntry(owner=actor, **values)
    if tags is not None and any(tag.profile_id != item.profile_id for tag in tags):
        raise ValidationError('Tags must belong to the same profile.')
    if item.asset.upload_status != 'ready' or item.asset.resource_type != 'image':
        raise ValidationError('Choose a ready image.')
    if item.status == 'published' and item.approved and item.asset.visibility != 'public':
        raise ValidationError('Publishing requires a public asset.')
    try:
        item.full_clean()
    except DjangoValidationError as exc:
        raise ValidationError(exc.messages) from None
    item.save()
    if tags is not None:
        item.tags.set(tags)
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


TAXONOMIES = {'albums': (Album, GalleryTaxonomySerializer),
              'categories': (GalleryCategory, GalleryCategorySerializer),
              'tags': (GalleryTag, GalleryTagSerializer)}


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
            raise ValidationError(exc.messages) from None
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
            raise ValidationError(exc.messages) from None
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
                save_entry(request.user, {'status': 'published', 'approved': True, 'publish_at': timezone.now()}, item)
        return private({'results': GalleryEntrySerializer([locked[i] for i in ids], many=True).data})
