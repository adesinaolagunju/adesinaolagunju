"""Phase R9 part 2: Studio tools for Experience.

- ``GET  /api/v1/admin/career/usage?profile=<id>``: how often each organisation and skill is used, for the
  Organisations tab (which ones can be deleted) and the skills board ("used in 4 projects, 3 roles").
- ``POST /api/v1/admin/career/organizations/merge``: keeps one organisation and moves every job, education entry
  and credential from the others to it, then deletes the others. One transaction; every record checks its revision.

Both are owner-only (``ProtectedView``) and excluded from the public schema.
"""
from django.db import transaction
from django.db.models import Count, F
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from .auth_views import ProtectedView
from .errors import Conflict
from .models import CareerOrganization, ContentAudit, Credential, Education, Experience, Skill, SiteProfile

ORGANIZATION_USERS = (('experiences', Experience), ('education', Education), ('credentials', Credential))
SKILL_USERS = ('projects', 'experiences', 'credentials', 'services')
MAX_MERGE = 20


def _profile(value):
    text = str(value or '')
    if not text.isdigit() or len(text) > 10:
        raise ValidationError('A valid profile is required.')
    profile = SiteProfile.objects.filter(pk=int(text)).first()
    if not profile:
        raise ValidationError('A valid profile is required.')
    return profile


def _private(data, status=200):
    response = Response(data, status=status)
    response['Cache-Control'] = 'private, no-store'
    return response


def _is_public(item, now):
    return item.status == 'published' and item.publish_at is not None and item.publish_at <= now


@extend_schema(exclude=True)
class CareerUsageView(ProtectedView):
    def get(self, request):
        profile = _profile(request.query_params.get('profile'))
        organizations = {}
        for key, model in ORGANIZATION_USERS:
            rows = model.objects.filter(profile=profile, organization__isnull=False).values('organization').annotate(total=Count('id'))
            for row in rows:
                organizations.setdefault(str(row['organization']), {name: 0 for name, _model in ORGANIZATION_USERS})[key] = row['total']
        skills = {}
        annotated = Skill.objects.filter(profile=profile).annotate(
            **{f'used_{name}': Count(name, distinct=True) for name in SKILL_USERS}).values('id', *[f'used_{name}' for name in SKILL_USERS])
        for row in annotated:
            counts = {name: row[f'used_{name}'] for name in SKILL_USERS}
            if any(counts.values()):
                skills[str(row['id'])] = counts
        return _private({'organizations': organizations, 'skills': skills})


class MergeEntrySerializer(serializers.Serializer):
    id = serializers.IntegerField(min_value=1)
    revision = serializers.IntegerField(min_value=0)


class MergeInputSerializer(serializers.Serializer):
    profile = serializers.IntegerField(min_value=1)
    keep = MergeEntrySerializer()
    merge = MergeEntrySerializer(many=True, allow_empty=False, max_length=MAX_MERGE)


@extend_schema(exclude=True)
class CareerOrganizationMergeView(ProtectedView):
    @transaction.atomic
    def post(self, request):
        serializer = MergeInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        profile = _profile(values['profile'])
        keep_id = values['keep']['id']
        merge_ids = [entry['id'] for entry in values['merge']]
        if keep_id in merge_ids or len(set(merge_ids)) != len(merge_ids):
            raise ValidationError('Choose one organisation to keep and different ones to merge into it.')
        wanted = {keep_id: values['keep']['revision'], **{entry['id']: entry['revision'] for entry in values['merge']}}
        found = {item.pk: item for item in CareerOrganization.objects.select_for_update().filter(pk__in=wanted)}
        if set(found) != set(wanted) or any(item.profile_id != profile.pk for item in found.values()):
            raise ValidationError('Every organisation must exist and belong to this profile.')
        if any(found[pk].revision != revision for pk, revision in wanted.items()):
            raise Conflict
        keep = found[keep_id]
        merged = [found[pk] for pk in merge_ids]
        now = timezone.now()

        moved = {}
        for key, model in ORGANIZATION_USERS:
            moved[key] = model.objects.filter(organization_id__in=merge_ids).update(
                organization=keep, revision=F('revision') + 1, updated_at=now)
        # Details the kept one lacks are taken from the first merged one that has them.
        for field in ('website', 'description'):
            if not getattr(keep, field):
                donor = next((item for item in merged if getattr(item, field)), None)
                if donor:
                    setattr(keep, field, getattr(donor, field))
        # If any merged organisation was on the public site, the kept one must be too, or the moved entries would lose
        # their organisation name publicly.
        published = False
        if not _is_public(keep, now) and any(_is_public(item, now) for item in merged):
            keep.status = 'published'
            keep.publish_at = min(item.publish_at for item in merged if _is_public(item, now))
            published = True
        keep.revision += 1
        keep.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='merged', revision=keep.revision,
                                    entity_type='careerorganization', entity_id=keep.pk)
        for item in merged:
            ContentAudit.objects.create(actor=request.user, profile=profile, event='merged-away', revision=item.revision,
                                        entity_type='careerorganization', entity_id=item.pk)
            item.delete()
        return _private({
            'kept': {'id': keep.pk, 'name': keep.name, 'revision': keep.revision, 'status': keep.status},
            'moved': moved, 'deleted': len(merged), 'published': published,
        })
