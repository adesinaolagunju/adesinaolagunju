from django.contrib.auth import get_user_model
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .article_services import safe_url
from .career_serializers import PublicMediaSerializer
from .models import Article, Category, MediaUsage, Reference, Tag
from .portfolio_serializers import media_payload


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

class PublicCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('slug', 'name', 'description', 'position')
        read_only_fields = fields


class PublicTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ('slug', 'name')
        read_only_fields = fields


class PublicReferenceSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = Reference
        fields = ('label', 'url', 'kind', 'note')
        read_only_fields = fields

    @extend_schema_field(serializers.URLField())
    def get_url(self, obj):
        try:
            return safe_url(obj.url, required=True)
        except Exception:
            return ''


class PublicArticleSummarySerializer(serializers.ModelSerializer):
    category = serializers.SerializerMethodField()
    tags = serializers.SerializerMethodField()
    cover = serializers.SerializerMethodField()
    published_at = serializers.DateTimeField(source='publish_at', read_only=True)

    class Meta:
        model = Article
        fields = ('slug', 'title', 'subtitle', 'excerpt', 'category', 'tags', 'published_at', 'reading_time',
                  'featured', 'featured_order', 'cover')
        read_only_fields = fields

    @extend_schema_field(PublicCategorySerializer(allow_null=True))
    def get_category(self, obj):
        category = obj.public_category if hasattr(obj, 'public_category') else \
            Category.public.filter(pk=obj.category_id).first()
        return PublicCategorySerializer(category).data if category else None

    @extend_schema_field(PublicTagSerializer(many=True))
    def get_tags(self, obj):
        tags = obj.public_tags if hasattr(obj, 'public_tags') else \
            Tag.public.filter(articles=obj).order_by('position', 'id')
        return PublicTagSerializer(tags, many=True).data

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_cover(self, obj):
        return media_payload(obj.cover) if obj.cover_id else None


class PublicArticleDetailSerializer(PublicArticleSummarySerializer):
    references = serializers.SerializerMethodField()
    seo = serializers.SerializerMethodField()
    author = serializers.SerializerMethodField()

    class Meta(PublicArticleSummarySerializer.Meta):
        fields = PublicArticleSummarySerializer.Meta.fields + (
            'body', 'body_schema_version', 'safe_html', 'plain_text', 'headings', 'references', 'seo', 'author',
        )

    @extend_schema_field(PublicReferenceSerializer(many=True))
    def get_references(self, obj):
        references = obj.public_references if hasattr(obj, 'public_references') else \
            Reference.public.filter(article=obj).order_by('position', 'id')
        return PublicReferenceSerializer(references, many=True).data

    @extend_schema_field(serializers.DictField())
    def get_seo(self, obj):
        try:
            canonical = safe_url(obj.canonical_url)
        except Exception:
            canonical = ''
        return {'meta_title': obj.meta_title, 'meta_description': obj.meta_description,
                'canonical_url': canonical, 'noindex': obj.noindex}

    @extend_schema_field(serializers.CharField())
    def get_author(self, obj):
        return obj.author.get_full_name().strip() or obj.author.username


class PublicTaxonomySerializer(serializers.Serializer):
    slug = serializers.SlugField()
    display_name = serializers.CharField()
    navigation = serializers.ListField(child=serializers.CharField())
    categories = PublicCategorySerializer(many=True)
    tags = PublicTagSerializer(many=True)
    article_count = serializers.IntegerField()


class PublicWritingSerializer(PublicTaxonomySerializer):
    headline = serializers.CharField(allow_blank=True)
    active_category = serializers.CharField(allow_blank=True)
    active_tag = serializers.CharField(allow_blank=True)
    search = serializers.CharField(allow_blank=True)
    articles = PublicArticleSummarySerializer(many=True)


class PublicArticlePageSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    pages = serializers.IntegerField()
    results = PublicArticleSummarySerializer(many=True)
    categories = PublicCategorySerializer(many=True)
    tags = PublicTagSerializer(many=True)


class PublicReadingArticleSerializer(PublicArticleDetailSerializer):
    related = PublicArticleSummarySerializer(many=True, read_only=True)

    class Meta(PublicArticleDetailSerializer.Meta):
        fields = PublicArticleDetailSerializer.Meta.fields + ('related',)


# ---------------------------------------------------------------------------
# Studio API
# ---------------------------------------------------------------------------

class AdminCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('id', 'profile', 'name', 'slug', 'description', 'position', 'status', 'approved', 'publish_at',
                  'revision')
        read_only_fields = ('id', 'revision')


class AdminTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ('id', 'profile', 'name', 'slug', 'description', 'position', 'status', 'approved', 'publish_at',
                  'revision')
        read_only_fields = ('id', 'revision')


class AdminReferenceSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = Reference
        fields = ('id', 'label', 'url', 'kind', 'note', 'is_public', 'position')


class AdminArticleSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all())
    tags = serializers.PrimaryKeyRelatedField(queryset=Tag.objects.all(), many=True, required=False)
    author = serializers.PrimaryKeyRelatedField(queryset=get_user_model().objects.filter(is_active=True), required=False)
    references = AdminReferenceSerializer(many=True, required=False)
    body = serializers.JSONField(required=False)
    body_schema_version = serializers.IntegerField(required=False, min_value=1)
    cover_asset_id = serializers.IntegerField(required=False, allow_null=True, write_only=True)
    attached_cover_asset_id = serializers.SerializerMethodField()
    plain_text = serializers.CharField(read_only=True)
    safe_html = serializers.CharField(read_only=True)
    reading_time = serializers.IntegerField(read_only=True)
    headings = serializers.JSONField(read_only=True)

    class Meta:
        model = Article
        fields = ('id', 'profile', 'title', 'subtitle', 'excerpt', 'slug', 'category', 'tags', 'author',
                  'cover_asset_id', 'attached_cover_asset_id', 'body', 'body_schema_version', 'plain_text',
                  'safe_html', 'reading_time', 'headings', 'meta_title', 'meta_description', 'canonical_url',
                  'noindex', 'featured', 'featured_order', 'private_note', 'status', 'approved', 'publish_at',
                  'revision', 'updated_at', 'references')
        read_only_fields = ('id', 'revision', 'updated_at', 'attached_cover_asset_id', 'plain_text', 'safe_html',
                            'reading_time', 'headings')

    def get_attached_cover_asset_id(self, obj):
        usage = MediaUsage.objects.filter(
            content_type=obj._meta.label_lower, object_id=obj.pk, role='cover').order_by('pk').first()
        return usage.asset_id if usage else None


class AdminPreviewArticleSerializer(serializers.ModelSerializer):
    category = serializers.SerializerMethodField()
    tags = serializers.SerializerMethodField()
    cover = serializers.SerializerMethodField()
    references = serializers.SerializerMethodField()
    author = serializers.SerializerMethodField()
    published_at = serializers.DateTimeField(source='publish_at', read_only=True)

    class Meta:
        model = Article
        fields = ('slug', 'title', 'subtitle', 'excerpt', 'category', 'tags', 'author', 'cover', 'body',
                  'body_schema_version', 'safe_html', 'plain_text', 'reading_time', 'headings', 'references',
                  'published_at', 'meta_title', 'meta_description', 'canonical_url', 'noindex', 'featured',
                  'featured_order', 'status', 'approved')
        read_only_fields = fields

    @extend_schema_field(PublicCategorySerializer())
    def get_category(self, obj):
        return PublicCategorySerializer(obj.category).data

    @extend_schema_field(PublicTagSerializer(many=True))
    def get_tags(self, obj):
        return PublicTagSerializer(obj.tags.order_by('position', 'id'), many=True).data

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_cover(self, obj):
        return media_payload(obj.cover) if obj.cover_id else None

    @extend_schema_field(PublicReferenceSerializer(many=True))
    def get_references(self, obj):
        return PublicReferenceSerializer(obj.references.filter(is_public=True).order_by('position', 'id'), many=True).data

    @extend_schema_field(serializers.CharField())
    def get_author(self, obj):
        return obj.author.get_full_name().strip() or obj.author.username


class PreviewArticleInputSerializer(serializers.Serializer):
    """Unsaved draft fields accepted by the authenticated preview endpoint."""

    title = serializers.CharField(max_length=200, allow_blank=True, required=False)
    subtitle = serializers.CharField(max_length=250, allow_blank=True, required=False)
    excerpt = serializers.CharField(allow_blank=True, required=False)
    body = serializers.JSONField(required=False)
    body_schema_version = serializers.IntegerField(required=False, min_value=1)
    references = AdminReferenceSerializer(many=True, required=False)
    status = serializers.ChoiceField(choices=['draft', 'published', 'archived'], required=False)
    approved = serializers.BooleanField(required=False)
    publish_at = serializers.DateTimeField(required=False, allow_null=True)
