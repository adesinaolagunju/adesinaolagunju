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


def _media_payload(asset):
    url = public_url(asset)
    if not url:
        return None
    return {'url': url, 'alt': asset.alt, 'width': asset.width, 'height': asset.height,
            'caption': asset.caption, 'credit': asset.credit}


class CareerLookup:
    """Everything the career serializers need, loaded in a fixed number of queries.

    Without it each item asked the database for its organisation, skills and media one by one (140 queries for the
    current data, about 30 s against a remote database). Results match the per-item helpers above.
    """

    MEDIA_ROLES = ('evidence', 'certificate')

    def __init__(self, profile, items):
        self.public_org_ids = set(CareerOrganization.public.filter(profile=profile).values_list('pk', flat=True))
        skills = list(Skill.public.filter(profile=profile))
        skills.sort(key=lambda skill: (skill.name.lower(), skill.pk))
        self.public_skill_ids = {skill.pk for skill in skills}
        self.skills_by_group = {}
        for skill in skills:
            self.skills_by_group.setdefault(skill.group_id, []).append(skill)
        self.media = {}
        keys = {(item._meta.label_lower, item.pk) for item in items}
        if keys:
            usages = (MediaUsage.objects.filter(
                content_type__in={key[0] for key in keys}, object_id__in={key[1] for key in keys},
                role__in=self.MEDIA_ROLES, asset__visibility='public', asset__upload_status='ready',
            ).select_related('asset').order_by('pk'))
            for usage in usages:
                self.media.setdefault((usage.content_type, usage.object_id, usage.role), usage.asset)

    def organization(self, obj):
        organization = obj.organization
        if organization and organization.pk in self.public_org_ids:
            return organization.name
        fallback = getattr(obj, 'organization_name', '') or getattr(obj, 'issuer_name', '')
        return fallback or None

    def skill_names(self, obj):
        # obj.skills.all() uses the prefetch cache set up by public_career.
        items = [skill for skill in obj.skills.all() if skill.pk in self.public_skill_ids]
        items.sort(key=lambda skill: (skill.name.lower(), skill.pk))
        return [{'slug': skill.slug, 'name': skill.name} for skill in items]

    def group_skills(self, group):
        return self.skills_by_group.get(group.pk, [])

    def media_for(self, obj, role):
        asset = self.media.get((obj._meta.label_lower, obj.pk, role))
        return _media_payload(asset) if asset else None


def _lookup(serializer):
    return serializer.context.get('career_lookup')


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
        return None if obj.is_confidential else (_lookup(self).organization(obj) if _lookup(self) else safe_public_organization(obj))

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
        return [] if obj.is_confidential else (_lookup(self).skill_names(obj) if _lookup(self) else public_skill_names(obj))

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_media(self, obj):
        return None if obj.is_confidential else (_lookup(self).media_for(obj, 'evidence') if _lookup(self) else media_for(obj, 'evidence'))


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
        return (_lookup(self).organization(obj) if _lookup(self) else safe_public_organization(obj))

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_achievements(self, obj):
        return obj.achievements

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_media(self, obj):
        return (_lookup(self).media_for(obj, 'evidence') if _lookup(self) else media_for(obj, 'evidence'))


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
        lookup = _lookup(self)
        if lookup:
            return PublicSkillSerializer(lookup.group_skills(obj), many=True).data
        items = Skill.public.filter(group=obj, profile_id=obj.profile_id).order_by(Lower('name'), 'id')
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
        return (_lookup(self).organization(obj) if _lookup(self) else safe_public_organization(obj))

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_achievements(self, obj):
        return obj.achievements

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_verified_url(self, obj):
        return obj.verified_url or None if obj.verification_status == 'verified' else None

    @extend_schema_field(PublicSkillRefSerializer(many=True))
    def get_skills(self, obj):
        return (_lookup(self).skill_names(obj) if _lookup(self) else public_skill_names(obj))

    @extend_schema_field(PublicMediaSerializer(allow_null=True))
    def get_media(self, obj):
        return (_lookup(self).media_for(obj, 'certificate') if _lookup(self) else media_for(obj, 'certificate'))


class PublicCareerSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    display_name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    navigation = serializers.ListField(child=serializers.CharField())
    experiences = PublicExperienceSerializer(many=True)
    education = PublicEducationSerializer(many=True)
    skill_groups = PublicSkillGroupSerializer(many=True)
    credentials = PublicCredentialSerializer(many=True)
