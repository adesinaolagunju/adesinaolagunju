from django.db.models.functions import Lower
import re
import unicodedata
from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import Http404, HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .career_pdf import PdfLines
from .career_serializers import CareerLookup, PublicCareerSerializer
from .career_services import CredentialImportError, clean_instance, find_overlaps, import_credentials, set_media_usage
from .content_views import Conflict
from .delete_services import delete_permanently, permanent_requested
from .models import (Article, CareerOrganization, ContentAudit, Credential, Education, Experience, IdentitySection,
                     MediaUsage, SiteProfile, SiteSettings, Skill, SkillGroup,
                     partial_date_bounds as date_bounds, validate_lines)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def public_career(profile, settings):
    experiences = list(Experience.public.filter(profile=profile).select_related('organization')
                       .prefetch_related('skills').order_by('id'))
    education = list(Education.public.filter(profile=profile).select_related('organization').order_by('id'))
    groups = list(SkillGroup.public.filter(profile=profile).order_by(Lower('name'), 'id'))
    credentials = list(Credential.public.filter(profile=profile).select_related('organization')
                       .prefetch_related('skills').order_by('id'))
    lookup = CareerLookup(profile, [*experiences, *education, *credentials])

    for item in experiences:
        item._sort_key = date_bounds(item.start_precision, item.start_year, item.start_month, item.start_day) or date.min
    for item in education:
        item._sort_key = date_bounds(item.start_precision, item.start_year, item.start_month, item.start_day) or date.min
    for item in credentials:
        item._sort_key = date_bounds(item.issued_precision, item.issued_year, item.issued_month, item.issued_day) or date.min
    experiences.sort(key=lambda item: item._sort_key, reverse=True)
    education.sort(key=lambda item: item._sort_key, reverse=True)
    credentials.sort(key=lambda item: item._sort_key, reverse=True)

    navigation = []
    if profile.bio.strip() or IdentitySection.public.filter(profile=profile).exists():
        navigation.append('about')
    if experiences:
        navigation.append('experience')
    if education:
        navigation.append('education')
    if any(lookup.group_skills(group) for group in groups):
        navigation.append('skills')
    if credentials:
        navigation.append('certifications')
    if Article.public.filter(profile=profile).exists():
        navigation.append('insights')
    if settings.show_resume and (experiences or education or groups or credentials):
        navigation.append('resume')

    payload = {
        'slug': profile.slug, 'display_name': profile.display_name, 'headline': profile.headline,
        'navigation': navigation, 'experiences': experiences, 'education': education,
        'skill_groups': groups, 'credentials': credentials,
    }
    return PublicCareerSerializer(payload, context={'career_lookup': lookup}).data


def visible_profile(slug, *, require_resume=False):
    profile = SiteProfile.public.filter(slug=slug).first()
    settings = SiteSettings.objects.filter(profile=profile).first() if profile else None
    if not profile or not settings or (require_resume and not settings.show_resume):
        raise Http404
    return profile, settings


class PublicCareerView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicCareerSerializer)
    def get(self, request, slug):
        profile, settings = visible_profile(slug)
        response = Response(public_career(profile, settings))
        response['Cache-Control'] = 'no-store'
        return response


class PublicResumeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicCareerSerializer)
    def get(self, request, slug):
        profile, settings = visible_profile(slug, require_resume=True)
        response = Response(public_career(profile, settings))
        response['Cache-Control'] = 'no-store'
        return response


def format_partial(item, prefix, *, end=False):
    def value(key):
        return item[key] if isinstance(item, dict) else getattr(item, key)

    precision = value(f'{prefix}_precision') or ''
    if not precision:
        return ''
    year = value(f'{prefix}_year')
    if precision == 'year':
        return str(year).zfill(4)
    month = str(value(f'{prefix}_month') or 0).zfill(2)
    if precision == 'month':
        return f'{year:04d}-{month}'
    day = str(value(f'{prefix}_day') or 0).zfill(2)
    return f'{year:04d}-{month}-{day}'


def date_label(item, *, current_key=None, issued=False):
    if issued:
        start = format_partial(item, 'issued')
        expires = format_partial(item, 'expires', end=True)
        return f'Issued {start}' + (f' · Expires {expires}' if expires else '')
    if current_key and item[current_key]:
        return f'{format_partial(item, "start")} – Present'
    start = format_partial(item, 'start')
    end = format_partial(item, 'end', end=True)
    return start + (f' – {end}' if end else '')


def pdf_from_career(data, extras=None):
    """The résumé PDF. ``extras`` adds awards and languages (phase R7; each list is empty unless its feature is on)."""
    extras = extras or {}
    pdf = PdfLines(title=data['display_name'], subtitle=(data['headline'] or 'Professional profile'))
    experiences = data['experiences']
    if experiences:
        pdf.heading('Experience')
        for item in experiences:
            title = item['role']
            if item.get('organization'):
                title += f' — {item["organization"]}'
            pdf.add(title, bold=True)
            pdf.add(date_label(item, current_key='is_current'), muted=True)
            if not item['is_redacted']:
                for line in ([item['summary']] if item['summary'] else []) + list(item['achievements']):
                    pdf.add('• ' + line)
    if data['education']:
        pdf.heading('Education')
        for item in data['education']:
            title = item['degree']
            if item['organization']:
                title += f' — {item["organization"]}'
            pdf.add(title, bold=True)
            pdf.add(date_label(item, current_key='is_current'), muted=True)
            for line in ([item['summary']] if item['summary'] else []) + list(item['achievements']):
                pdf.add('• ' + line)
    if data['skill_groups']:
        pdf.heading('Skills')
        for group in data['skill_groups']:
            names = ', '.join(skill['name'] for skill in group['skills'])
            if names:
                pdf.add(f'{group["name"]}: {names}')
    if data['credentials']:
        pdf.heading('Certifications')
        for item in data['credentials']:
            title = item['title']
            if item['issuer']:
                title += f' — {item["issuer"]}'
            pdf.add(title, bold=True)
            pdf.add(date_label(item, issued=True), muted=True)
            if item['verified_url']:
                pdf.add(item['verified_url'], muted=True)
    if extras.get('awards'):
        pdf.heading('Awards')
        for item in extras['awards']:
            pdf.add(item['title'], bold=True)
            detail = ', '.join(str(part) for part in (item.get('issuer'), item.get('year')) if part)
            if detail:
                pdf.add(detail, muted=True)
            if item.get('description'):
                pdf.add(item['description'])
    if extras.get('languages'):
        pdf.heading('Languages')
        pdf.add(', '.join(f'{item["name"]} ({item["proficiency_label"]})' for item in extras['languages']))
    return pdf.build()


def resume_filename(name):
    """Phase R11 part 3: "Ada-Example-Resume.pdf" from the profile's name (ASCII letters and digits only)."""
    words = re.findall(r'[A-Za-z0-9]+', unicodedata.normalize('NFKD', name or '').encode('ascii', 'ignore').decode())
    stem = '-'.join(words)[:60].strip('-')
    return f'{stem}-Resume.pdf' if stem else 'Resume.pdf'


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
class PublicResumePdfView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, slug):
        profile, settings = visible_profile(slug, require_resume=True)
        from .features_views import public_extras  # local import: features_views is a sibling view module
        data = public_career(profile, settings)
        response = HttpResponse(pdf_from_career(data, public_extras(profile)), content_type='application/pdf')
        response['Content-Disposition'] = f'inline; filename="{resume_filename(profile.display_name)}"'
        response['Cache-Control'] = 'no-store'
        return response


# ---------------------------------------------------------------------------
# Studio API
# ---------------------------------------------------------------------------

class MediaIdField(serializers.IntegerField):
    pass


def attached_media_id(obj, role):
    usage = MediaUsage.objects.filter(content_type=obj._meta.label_lower, object_id=obj.pk, role=role).order_by('pk').first()
    return usage.asset_id if usage else None


class AdminOrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = CareerOrganization
        fields = ('id', 'profile', 'name', 'slug', 'website', 'description', 'status', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class AdminEducationSerializer(serializers.ModelSerializer):
    media_asset_id = MediaIdField(required=False, allow_null=True, write_only=True)

    class Meta:
        model = Education
        fields = ('id', 'profile', 'organization', 'organization_name', 'slug', 'degree', 'field_of_study',
                  'location', 'summary', 'achievements', 'is_current', 'verified_url',
                  'start_precision', 'start_year', 'start_month', 'start_day',
                  'end_precision', 'end_year', 'end_month', 'end_day',
                  'status', 'publish_at', 'revision', 'media_asset_id', 'attached_media_id')
        read_only_fields = ('id', 'revision', 'attached_media_id')
    attached_media_id = serializers.SerializerMethodField()

    def get_attached_media_id(self, obj):
        return attached_media_id(obj, 'evidence')


class AdminExperienceSerializer(serializers.ModelSerializer):
    skills = serializers.PrimaryKeyRelatedField(queryset=Skill.objects.all(), many=True, required=False)
    media_asset_id = MediaIdField(required=False, allow_null=True, write_only=True)
    overlapping_ids = serializers.ListField(child=serializers.IntegerField(), read_only=True)

    class Meta:
        model = Experience
        fields = ('id', 'profile', 'organization', 'organization_name', 'slug', 'role', 'employment_type',
                  'location', 'summary', 'achievements', 'is_current', 'is_confidential', 'confidential_note',
                  'verified_url', 'skills',
                  'start_precision', 'start_year', 'start_month', 'start_day',
                  'end_precision', 'end_year', 'end_month', 'end_day',
                  'status', 'publish_at', 'revision', 'media_asset_id', 'attached_media_id', 'overlapping_ids')
        read_only_fields = ('id', 'revision', 'attached_media_id', 'overlapping_ids')
    attached_media_id = serializers.SerializerMethodField()

    def get_attached_media_id(self, obj):
        return attached_media_id(obj, 'evidence')


class AdminSkillGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = SkillGroup
        fields = ('id', 'profile', 'name', 'slug', 'description', 'position', 'status', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class AdminSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = ('id', 'profile', 'group', 'name', 'slug', 'description', 'position', 'is_featured',
                  'status', 'publish_at', 'revision')
        read_only_fields = ('id', 'revision')


class AdminCredentialSerializer(serializers.ModelSerializer):
    skills = serializers.PrimaryKeyRelatedField(queryset=Skill.objects.all(), many=True, required=False)
    media_asset_id = MediaIdField(required=False, allow_null=True, write_only=True)

    class Meta:
        model = Credential
        fields = ('id', 'profile', 'organization', 'issuer_name', 'title', 'slug', 'credential_id',
                  'credential_type', 'description', 'achievements', 'verification_status', 'verified_url',
                  'issued_precision', 'issued_year', 'issued_month', 'issued_day',
                  'expires_precision', 'expires_year', 'expires_month', 'expires_day', 'skills',
                  'status', 'publish_at', 'revision', 'media_asset_id', 'attached_media_id')
        read_only_fields = ('id', 'revision', 'attached_media_id')
    attached_media_id = serializers.SerializerMethodField()

    def get_attached_media_id(self, obj):
        return attached_media_id(obj, 'certificate')


RESOURCES = {
    'organizations': (CareerOrganization, AdminOrganizationSerializer, None),
    'education': (Education, AdminEducationSerializer, 'evidence'),
    'experiences': (Experience, AdminExperienceSerializer, 'evidence'),
    'skill-groups': (SkillGroup, AdminSkillGroupSerializer, None),
    'skills': (Skill, AdminSkillSerializer, None),
    'credentials': (Credential, AdminCredentialSerializer, 'certificate'),
}


def is_public(item):
    return item.status == 'published' and item.publish_at and item.publish_at <= timezone.now()


def validate_relations(profile, values):
    organization = values.get('organization')
    if organization and organization.profile_id != profile.pk:
        raise ValidationError('The organization must belong to the same profile.')
    group = values.get('group')
    if group and group.profile_id != profile.pk:
        raise ValidationError('The skill group must belong to the same profile.')
    for skill in values.get('skills', []):
        if skill.profile_id != profile.pk:
            raise ValidationError('Skills must belong to the same profile.')
    if 'achievements' in values:
        try:
            validate_lines(values['achievements'], 'Achievements')
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages[0]) from None


def audit(actor, item, event):
    ContentAudit.objects.create(actor=actor, profile=item.profile, event=event, revision=item.revision,
                                entity_type=item._meta.model_name, entity_id=item.pk)


def validate_model(item):
    try:
        clean_instance(item)
    except DjangoValidationError as exc:
        raise ValidationError(exc.messages[0]) from None


def apply_media(item, asset_id, role):
    try:
        set_media_usage(item, asset_id, role=role, public_required=is_public(item))
    except DjangoValidationError as exc:
        raise ValidationError(exc.messages[0]) from None


@extend_schema(exclude=True)
class CareerAdminList(ProtectedView):
    def get(self, request, resource):
        config = RESOURCES.get(resource)
        if not config:
            raise Http404
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10 or not SiteProfile.objects.filter(pk=profile_id).exists():
            raise ValidationError('A valid profile is required.')
        model, serializer_class, _role = config
        # Skills and groups are listed by name; other records by when they were added.
        ordering = (Lower('name'), 'id') if resource in ('skills', 'skill-groups') else ('id',)
        items = list(model.objects.filter(profile_id=profile_id).order_by(*ordering)[:500])
        data = serializer_class(items, many=True).data
        if resource == 'experiences':
            overlaps = find_overlaps(items)
            for index, item in enumerate(items):
                data[index]['overlapping_ids'] = overlaps.get(item.pk, [])
        response = Response({'results': data})
        response['Cache-Control'] = 'private, no-store'
        return response

    def post(self, request, resource):
        config = RESOURCES.get(resource)
        if not config:
            raise Http404
        model, serializer_class, role = config
        serializer = serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        if resource in ('skills', 'skill-groups'):
            # Skills and groups have no draft step in the Studio: a new one is shown on the site at once.
            values.setdefault('status', 'published')
        profile_id = values.pop('profile').pk
        profile = SiteProfile.objects.filter(pk=profile_id).first()
        if not profile:
            raise Http404
        validate_relations(profile, values)
        media_present = 'media_asset_id' in values
        asset_id = values.pop('media_asset_id', None)
        skills = values.pop('skills', None)
        item = model(owner=request.user, profile=profile, **values)
        validate_model(item)
        item.save()
        if skills is not None:
            item.skills.set(skills)
        if role and media_present:
            apply_media(item, asset_id, role)
        audit(request.user, item, 'created')
        response = Response(serializer_class(item).data, status=201)
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class CareerAdminDetail(ProtectedView):
    def get(self, request, resource, pk):
        config = RESOURCES.get(resource)
        if not config:
            raise Http404
        item = config[0].objects.filter(pk=pk).first()
        if not item:
            raise Http404
        response = Response(config[1](item).data)
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def patch(self, request, resource, pk):
        config = RESOURCES.get(resource)
        if not config:
            raise Http404
        model, serializer_class, role = config
        item = model.objects.select_for_update().filter(pk=pk).first()
        if not item:
            raise Http404
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        if 'profile' in request.data:
            raise ValidationError('Profile cannot be changed.')
        serializer = serializer_class(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        validate_relations(item.profile, values)
        media_present = 'media_asset_id' in values
        asset_id = values.pop('media_asset_id', None)
        skills = values.pop('skills', None)
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
        validate_model(item)
        item.save()
        if skills is not None:
            item.skills.set(skills)
        if role and media_present:
            apply_media(item, asset_id, role)
        audit(request.user, item, 'updated')
        response = Response(serializer_class(item).data)
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def delete(self, request, resource, pk):
        config = RESOURCES.get(resource)
        if not config:
            raise Http404
        model = config[0]
        item = model.objects.select_for_update().filter(pk=pk).first()
        if not item:
            raise Http404
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return Response(status=204, headers={'Cache-Control': 'private, no-store'})
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        item.status = 'archived'
        item.revision += 1
        item.save(update_fields=['status', 'revision', 'updated_at'])
        audit(request.user, item, 'archived')
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


class CredentialImportInputSerializer(serializers.Serializer):
    profile = serializers.IntegerField(min_value=1)
    credentials = serializers.ListField(child=serializers.DictField(), max_length=500)
    dry_run = serializers.BooleanField(required=False, default=False)


@extend_schema(exclude=True)
class CareerCredentialImportView(ProtectedView):
    def post(self, request):
        serializer = CredentialImportInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        profile = SiteProfile.objects.filter(pk=values['profile']).first()
        if not profile:
            raise Http404
        try:
            result = import_credentials(actor=request.user, profile=profile,
                                        entries=values['credentials'], dry_run=values.get('dry_run', False))
        except CredentialImportError as exc:
            raise ValidationError(str(exc)) from None
        response = Response(result)
        response['Cache-Control'] = 'private, no-store'
        return response
