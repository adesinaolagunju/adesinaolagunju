from django.db.models.functions import Lower
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .media_services import public_url
from .models import (CareerOrganization, Credential, Education, Experience, MediaUsage, Skill, SkillGroup,
                     SiteProfile, SiteSettings)


def safe_public_organization(obj):
    organization = obj.organization
    if organization and CareerOrganization.public.filter(pk=organization.pk).exists():
        return organization.name
    fallback = getattr(obj, 'organization_name', '') or getattr(obj, 'issuer_name', '')
    return fallback or None


def media_for(obj, role):
    usage = MediaUsage.objects.filter(
        content_type=obj._meta.label_lower, object_id=obj.pk, role=role,
        asset__visibility='public', asset__upload_status='ready',
    ).select_related('asset').order_by('pk').first()
    if not usage:
        return None
    asset = usage.asset
    url = public_url(asset)
    if not url:
        return None
    return {'url': url, 'alt': asset.alt, 'width': asset.width, 'height': asset.height,
            'caption': asset.caption, 'credit': asset.credit}


def public_skill_names(obj):
    return list(Skill.public.filter(pk__in=obj.skills.values_list('pk', flat=True)).order_by(Lower('name'), 'id').values(
        'slug', 'name'))


class PublicMediaSerializer(serializers.Serializer):
    url = serializers.URLField()
    alt = serializers.CharField()
    width = serializers.IntegerField()
    height = serializers.IntegerField()
    caption = serializers.CharField()
    credit = serializers.CharField()


class PublicOrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = CareerOrganization
        fields = ('slug', 'name', 'website', 'description')
        read_only_fields = fields


class PublicSkillRefSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    name = serializers.CharField()


class PublicExperienceSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    organization = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    summary = serializers.SerializerMethodField()
    achievements = serializers.SerializerMethodField()
    verified_url = serializers.SerializerMethodField()
    skills = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()
    is_redacted = serializers.SerializerMethodField()

    class Meta:
        model = Experience
        fields = ('slug', 'role', 'organization', 'employment_type', 'location', 'summary', 'achievements',
                  'is_current', 'is_redacted', 'start_precision', 'start_year', 'start_month', 'start_day',
                  'end_precision', 'end_year', 'end_month', 'end_day', 'verified_url', 'skills', 'media')
        read_only_fields = fields

    @extend_schema_field(serializers.CharField())
    def get_role(self, obj):
        return 'Confidential experience' if obj.is_confidential else obj.role

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_organization(self, obj):
        return None if obj.is_confidential else safe_public_organization(obj)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_location(self, obj):
        return None if obj.is_confidential else (obj.location or None)

    @extend_schema_field(serializers.CharField())
    def get_summary(self, obj):
        return '' if obj.is_confidential else obj.summary

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_achievements(self, obj):
        return [] if obj.is_confidential else obj.achievements

    @extend_schema_field(serializers.BooleanField())
    def get_is_redacted(self, obj):
        return bool(obj.is_confidential)

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_verified_url(self, obj):
        return None if obj.is_confidential else (obj.verified_url or None)

    @extend_schema_field(PublicSkillRefSerializer(many=True))
    def get_skills(self, obj):
        return [] if obj.is_confidential else public_skill_names(obj)

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_media(self, obj):
        return None if obj.is_confidential else media_for(obj, 'evidence')


class PublicEducationSerializer(serializers.ModelSerializer):
    organization = serializers.SerializerMethodField()
    achievements = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()

    class Meta:
        model = Education
        fields = ('slug', 'degree', 'field_of_study', 'organization', 'location', 'summary', 'achievements',
                  'is_current', 'start_precision', 'start_year', 'start_month', 'start_day',
                  'end_precision', 'end_year', 'end_month', 'end_day', 'verified_url', 'media')
        read_only_fields = fields

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_organization(self, obj):
        return safe_public_organization(obj)

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_achievements(self, obj):
        return obj.achievements

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_media(self, obj):
        return media_for(obj, 'evidence')


class PublicSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = ('slug', 'name', 'description', 'position', 'is_featured')
        read_only_fields = fields


class PublicSkillGroupSerializer(serializers.ModelSerializer):
    skills = serializers.SerializerMethodField()

    class Meta:
        model = SkillGroup
        fields = ('slug', 'name', 'description', 'position', 'skills')
        read_only_fields = fields

    @extend_schema_field(PublicSkillSerializer(many=True))
    def get_skills(self, obj):
        items = Skill.public.filter(group=obj, profile=obj.profile).order_by(Lower('name'), 'id')
        return PublicSkillSerializer(items, many=True).data


class PublicCredentialSerializer(serializers.ModelSerializer):
    issuer = serializers.SerializerMethodField()
    achievements = serializers.SerializerMethodField()
    verified_url = serializers.SerializerMethodField()
    skills = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()

    class Meta:
        model = Credential
        fields = ('slug', 'title', 'issuer', 'credential_id', 'credential_type', 'description', 'achievements',
                  'verification_status', 'verified_url', 'issued_precision', 'issued_year', 'issued_month',
                  'issued_day', 'expires_precision', 'expires_year', 'expires_month', 'expires_day',
                  'skills', 'media')
        read_only_fields = fields

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_issuer(self, obj):
        return safe_public_organization(obj)

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_achievements(self, obj):
        return obj.achievements

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_verified_url(self, obj):
        return obj.verified_url or None if obj.verification_status == 'verified' else None

    @extend_schema_field(PublicSkillRefSerializer(many=True))
    def get_skills(self, obj):
        return public_skill_names(obj)

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_media(self, obj):
        return media_for(obj, 'certificate')


class PublicCareerSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    display_name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    navigation = serializers.ListField(child=serializers.CharField())
    experiences = PublicExperienceSerializer(many=True)
    education = PublicEducationSerializer(many=True)
    skill_groups = PublicSkillGroupSerializer(many=True)
    credentials = PublicCredentialSerializer(many=True)
