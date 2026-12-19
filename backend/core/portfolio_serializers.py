from django.db.models.functions import Lower
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .media_services import public_url
from .models import (MediaAsset, MediaUsage, Project, ProjectLink, ProjectMedia, ProjectMetric, ProjectSection, Skill, SkillGroup)
from .portfolio_services import safe_url
from .career_serializers import PublicMediaSerializer


def media_payload(asset, *, role=''):
    url = public_url(asset)
    if not url:
        return None
    data = {'url': url, 'alt': asset.alt, 'width': asset.width, 'height': asset.height,
            'caption': asset.caption, 'credit': asset.credit}
    if role:
        data['role'] = role
    return data


def cover_payload(project):
    usage = MediaUsage.objects.filter(
        content_type=project._meta.label_lower, object_id=project.pk, role='cover',
        asset__visibility=MediaAsset.Visibility.PUBLIC, asset__upload_status='ready',
        asset__resource_type='image',
    ).select_related('asset').order_by('pk').first()
    return media_payload(usage.asset) if usage else None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def category_names(obj):
    """A case study's category names, in the order of the skill groups."""
    return list(obj.categories.order_by(Lower('name'), 'id').values_list('name', flat=True))


class PublicTechnologySerializer(serializers.ModelSerializer):
    """A technology shown on the public site. Technologies are skills; the public name stays "technology"."""
    class Meta:
        model = Skill
        fields = ('slug', 'name', 'position')
        read_only_fields = fields


class PublicProjectMediaSerializer(serializers.Serializer):
    url = serializers.URLField()
    alt = serializers.CharField()
    width = serializers.IntegerField()
    height = serializers.IntegerField()
    caption = serializers.CharField()
    credit = serializers.CharField()
    role = serializers.CharField()


class PublicMetricSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectMetric
        fields = ('label', 'value', 'evidence_note')
        read_only_fields = fields


class PublicLinkSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProjectLink
        fields = ('label', 'url', 'kind')
        read_only_fields = fields

    @extend_schema_field(serializers.URLField())
    def get_url(self, obj):
        try:
            return safe_url(obj.url, required=True)
        except Exception:
            return ''


class PublicSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectSection
        fields = ('kind', 'slug', 'title', 'body', 'position')
        read_only_fields = fields


class PublicProjectSummarySerializer(serializers.ModelSerializer):
    start_precision = serializers.CharField(allow_blank=True)
    end_precision = serializers.CharField(allow_blank=True)
    technologies = serializers.SerializerMethodField()
    categories = serializers.SerializerMethodField()
    cover = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ('slug', 'title', 'categories', 'classification', 'work_type', 'meta_title', 'meta_description', 'application_category', 'operating_system', 'summary', 'role', 'start_precision', 'start_year', 'start_month',
                  'start_day', 'end_precision', 'end_year', 'end_month', 'end_day', 'is_ongoing', 'featured',
                  'featured_order', 'technologies', 'cover')
        read_only_fields = fields

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_categories(self, obj):
        return category_names(obj)

    @extend_schema_field(PublicTechnologySerializer(many=True))
    def get_technologies(self, obj):
        items = Skill.public.filter(projects=obj).order_by(Lower('name'), 'id')
        return PublicTechnologySerializer(items, many=True).data

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_cover(self, obj):
        return cover_payload(obj)


class PublicProjectDetailSerializer(PublicProjectSummarySerializer):
    sections = serializers.SerializerMethodField()
    metrics = serializers.SerializerMethodField()
    links = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()
    related_projects = serializers.SerializerMethodField()

    class Meta(PublicProjectSummarySerializer.Meta):
        fields = PublicProjectSummarySerializer.Meta.fields + ('problem', 'solution', 'architecture', 'outcomes',
                                                               'lessons', 'sections', 'metrics', 'links', 'media',
                                                               'related_projects')

    @extend_schema_field(PublicSectionSerializer(many=True))
    def get_sections(self, obj):
        return PublicSectionSerializer(ProjectSection.public.filter(project=obj).order_by('position', 'id'), many=True).data

    @extend_schema_field(PublicMetricSerializer(many=True))
    def get_metrics(self, obj):
        return PublicMetricSerializer(ProjectMetric.public.filter(project=obj).order_by('position', 'id'), many=True).data

    @extend_schema_field(PublicLinkSerializer(many=True))
    def get_links(self, obj):
        return PublicLinkSerializer(ProjectLink.public.filter(project=obj).order_by('position', 'id'), many=True).data

    @extend_schema_field(PublicProjectMediaSerializer(many=True))
    def get_media(self, obj):
        items = ProjectMedia.public.filter(project=obj).select_related('asset').order_by('position', 'id')
        return [value for item in items if (value := media_payload(item.asset, role=item.role))]

    @extend_schema_field(PublicProjectSummarySerializer(many=True))
    def get_related_projects(self, obj):
        return PublicProjectSummarySerializer(getattr(obj, '_related_projects', []), many=True).data


class PublicPortfolioSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    display_name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    navigation = serializers.ListField(child=serializers.CharField())
    categories = serializers.ListField(child=serializers.CharField())
    technologies = PublicTechnologySerializer(many=True)
    active_category = serializers.CharField(allow_blank=True)
    active_technology = serializers.CharField(allow_blank=True)
    projects = PublicProjectSummarySerializer(many=True)


# ---------------------------------------------------------------------------
# Studio API
# ---------------------------------------------------------------------------

class AdminSectionSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = ProjectSection
        fields = ('id', 'kind', 'slug', 'title', 'body', 'position', 'status', 'publish_at', 'revision')
        read_only_fields = ('revision',)


class AdminMetricSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = ProjectMetric
        fields = ('id', 'label', 'value', 'evidence_note', 'claim_approved', 'position')


class AdminLinkSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = ProjectLink
        fields = ('id', 'label', 'url', 'kind', 'is_public', 'position')


class AdminProjectMediaSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = ProjectMedia
        fields = ('id', 'asset', 'role', 'caption', 'position', 'is_confidential')


class AdminProjectSerializer(serializers.ModelSerializer):
    # Still called `technologies` in the API; the values are skill ids.
    technologies = serializers.PrimaryKeyRelatedField(queryset=Skill.objects.all(), many=True, required=False, source='skills')
    # One or more skill groups.
    categories = serializers.PrimaryKeyRelatedField(queryset=SkillGroup.objects.all(), many=True)

    def validate_categories(self, value):
        if not value:
            raise serializers.ValidationError('Choose at least one category.')
        return value
    sections = AdminSectionSerializer(many=True, required=False)
    metrics = AdminMetricSerializer(many=True, required=False)
    links = AdminLinkSerializer(many=True, required=False)
    project_media = AdminProjectMediaSerializer(many=True, required=False)
    cover_asset_id = serializers.IntegerField(required=False, allow_null=True, write_only=True)
    attached_cover_asset_id = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ('id', 'profile', 'title', 'slug', 'categories', 'classification', 'work_type', 'meta_title', 'meta_description', 'application_category', 'operating_system', 'summary', 'role', 'problem', 'solution',
                  'architecture', 'outcomes', 'lessons',
                  'start_precision', 'start_year', 'start_month', 'start_day',
                  'end_precision', 'end_year', 'end_month', 'end_day', 'is_ongoing',
                  'is_confidential', 'private_note', 'featured', 'featured_order', 'technologies',
                  'status', 'publish_at', 'revision', 'updated_at',
                  'sections', 'metrics', 'links', 'project_media', 'cover_asset_id', 'attached_cover_asset_id')
        read_only_fields = ('id', 'revision', 'updated_at', 'attached_cover_asset_id')

    def get_attached_cover_asset_id(self, obj):
        usage = MediaUsage.objects.filter(
            content_type=obj._meta.label_lower, object_id=obj.pk, role='cover').order_by('pk').first()
        return usage.asset_id if usage else None


class AdminPreviewProjectSerializer(serializers.ModelSerializer):
    """The case study as the public page will show it once it is live (phase R9: the Studio side-by-side preview).

    The same visibility rules as the public detail, except that the project itself may still be a draft: published
    sections only, approved metrics, public links and public, ready, non-confidential images.
    """
    categories = serializers.SerializerMethodField()
    technologies = PublicTechnologySerializer(many=True, read_only=True, source='skills')
    cover = serializers.SerializerMethodField()
    sections = serializers.SerializerMethodField()
    metrics = serializers.SerializerMethodField()
    links = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()
    related_projects = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ('slug', 'title', 'categories', 'classification', 'work_type', 'meta_title', 'meta_description',
                  'application_category', 'operating_system', 'summary', 'role', 'problem', 'solution', 'architecture',
                  'outcomes', 'lessons', 'start_precision', 'start_year', 'start_month', 'start_day',
                  'end_precision', 'end_year', 'end_month', 'end_day', 'is_ongoing', 'featured',
                  'featured_order', 'technologies', 'cover', 'sections', 'metrics', 'links', 'media',
                  'related_projects', 'status')
        read_only_fields = fields

    def get_categories(self, obj):
        return category_names(obj)

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_cover(self, obj):
        return cover_payload(obj)

    @extend_schema_field(PublicSectionSerializer(many=True))
    def get_sections(self, obj):
        now = timezone.now()
        items = [item for item in obj.sections.order_by('position', 'id')
                 if item.status == 'published' and (item.publish_at is None or item.publish_at <= now)]
        return PublicSectionSerializer(items, many=True).data

    @extend_schema_field(PublicMetricSerializer(many=True))
    def get_metrics(self, obj):
        return PublicMetricSerializer([item for item in obj.metrics.order_by('position', 'id') if item.claim_approved], many=True).data

    @extend_schema_field(PublicLinkSerializer(many=True))
    def get_links(self, obj):
        return PublicLinkSerializer([item for item in obj.links.order_by('position', 'id') if item.is_public], many=True).data

    @extend_schema_field(PublicProjectMediaSerializer(many=True))
    def get_media(self, obj):
        items = obj.project_media.select_related('asset').filter(
            is_confidential=False, asset__visibility='public', asset__upload_status='ready', asset__resource_type='image').order_by('position', 'id')
        return [value for item in items if (value := media_payload(item.asset, role=item.role))]

    @extend_schema_field(PublicProjectSummarySerializer(many=True))
    def get_related_projects(self, obj):
        items = Project.objects.filter(profile=obj.profile, is_confidential=False).exclude(pk=obj.pk).order_by(
            '-featured', 'featured_order', '-start_year', 'id')[:4]
        return PublicProjectSummarySerializer(items, many=True).data
