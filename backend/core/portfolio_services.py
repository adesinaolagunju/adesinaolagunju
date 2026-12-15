from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone
from django.db.models.functions import Lower

from .models import (ContentAudit, MediaAsset, MediaUsage, Project, ProjectLink, ProjectMedia, ProjectMetric,
                     ProjectSection, SiteProfile, Skill, SkillGroup, validate_http_url)


class RevisionConflict(Exception):
    pass


def require_editor(actor):
    if not actor.is_authenticated or not actor.is_active or not actor.is_superuser:
        raise PermissionDenied


def clean_instance(instance):
    try:
        instance.full_clean()
    except ValidationError:
        raise ValidationError('Invalid portfolio content.') from None


def safe_url(value, *, required=False):
    if not value:
        if required:
            raise ValidationError('A URL is required.')
        return ''
    try:
        return validate_http_url(value, 'The URL')
    except ValidationError:
        raise ValidationError('Use an HTTP(S) URL without credentials.') from None


def is_public(item):
    if not item:
        return False
    return (item.status == 'published' and item.publish_at
            and item.publish_at <= timezone.now())


def resolve_asset(asset_or_id, *, public_required):
    if asset_or_id in (None, ''):
        return None
    asset_id = asset_or_id.pk if hasattr(asset_or_id, 'pk') else asset_or_id
    asset = MediaAsset.objects.filter(pk=asset_id).first()
    if not asset or asset.upload_status != 'ready' or asset.resource_type != 'image':
        raise ValidationError('Choose a ready image from the media library.')
    if public_required and asset.visibility != MediaAsset.Visibility.PUBLIC:
        raise ValidationError('Public project media requires a ready public image.')
    return asset


@transaction.atomic
def set_cover_media(project, asset, *, public_required):
    asset = resolve_asset(asset, public_required=public_required)
    content_type = project._meta.label_lower
    MediaUsage.objects.filter(content_type=content_type, object_id=project.pk, role='cover').delete()
    if asset:
        MediaUsage.objects.create(asset=asset, content_type=content_type, object_id=project.pk, role='cover')


def validate_relations(profile, values):
    skills = values.get('skills')
    if skills is not None:
        if any(item.profile_id != profile.pk for item in skills):
            raise ValidationError('Technologies must belong to the same profile.')
    categories = values.get('categories')
    if categories is not None:
        if any(item.profile_id != profile.pk for item in categories):
            raise ValidationError('Categories must belong to the same profile.')
    if 'url' in values:
        try:
            safe_url(values['url'])
        except ValidationError as exc:
            raise ValidationError(exc.messages[0]) from None


def visible_categories(projects):
    """Category names used by the supplied visible case studies, alphabetical (as the Work filter shows them)."""
    return sorted(set(SkillGroup.objects.filter(case_studies__in=projects).values_list('name', flat=True)), key=str.lower)


def visible_technologies(projects):
    """Public technologies (skills) actually used by the supplied visible projects."""
    return Skill.public.filter(projects__in=projects).distinct().order_by(Lower('name'), 'id')


def _entry_values(entry, allowed, label):
    if not isinstance(entry, dict):
        raise ValidationError(f'{label} must be an object.')
    if not set(entry).issubset(allowed):
        raise ValidationError(f'{label} contains unsupported fields.')
    return entry


def _sync_sections(project, actor, entries):
    allowed = {'id', 'kind', 'slug', 'title', 'body', 'position', 'status', 'publish_at'}
    keep = []
    for index, entry in enumerate(entries, 1):
        entry = _entry_values(entry, allowed, f'Section {index}')
        section = None
        if entry.get('id'):
            section = ProjectSection.objects.filter(pk=entry['id'], project=project).first()
            if not section:
                raise ValidationError(f'Section {index} does not belong to this project.')
        else:
            section = ProjectSection(owner=actor, project=project)
        for key, value in entry.items():
            if key != 'id':
                setattr(section, key, value)
        if section.pk:
            section.revision += 1
        clean_instance(section)
        section.save()
        keep.append(section.pk)
    for section in ProjectSection.objects.filter(project=project).exclude(pk__in=keep):
        section.status = 'archived'
        section.revision += 1
        section.save(update_fields=['status', 'revision', 'updated_at'])


def _sync_metrics(project, entries):
    allowed = {'id', 'label', 'value', 'evidence_note', 'claim_approved', 'position'}
    keep = []
    for index, entry in enumerate(entries, 1):
        entry = _entry_values(entry, allowed, f'Metric {index}')
        metric = None
        if entry.get('id'):
            metric = ProjectMetric.objects.filter(pk=entry['id'], project=project).first()
            if not metric:
                raise ValidationError(f'Metric {index} does not belong to this project.')
        else:
            metric = ProjectMetric(project=project)
        for key, value in entry.items():
            if key != 'id':
                setattr(metric, key, value)
        clean_instance(metric)
        metric.save()
        keep.append(metric.pk)
    ProjectMetric.objects.filter(project=project).exclude(pk__in=keep).delete()


def _sync_links(project, entries):
    allowed = {'id', 'label', 'url', 'kind', 'is_public', 'position'}
    keep = []
    for index, entry in enumerate(entries, 1):
        entry = _entry_values(entry, allowed, f'Link {index}')
        link = None
        if entry.get('id'):
            link = ProjectLink.objects.filter(pk=entry['id'], project=project).first()
            if not link:
                raise ValidationError(f'Link {index} does not belong to this project.')
        else:
            link = ProjectLink(project=project)
        for key, value in entry.items():
            if key != 'id':
                setattr(link, key, value)
        try:
            safe_url(link.url, required=True)
        except ValidationError as exc:
            raise ValidationError(exc.messages[0]) from None
        clean_instance(link)
        link.save()
        keep.append(link.pk)
    ProjectLink.objects.filter(project=project).exclude(pk__in=keep).delete()


def _sync_media(project, actor, entries, *, public_required):
    allowed = {'id', 'asset', 'role', 'caption', 'position', 'is_confidential'}
    keep = []
    for index, entry in enumerate(entries, 1):
        entry = _entry_values(entry, allowed, f'Media {index}')
        media = None
        if entry.get('id'):
            media = ProjectMedia.objects.filter(pk=entry['id'], project=project).first()
            if not media:
                raise ValidationError(f'Media {index} does not belong to this project.')
        else:
            media = ProjectMedia(project=project)
        values = dict(entry)
        asset = resolve_asset(values.get('asset'), public_required=public_required)
        values['asset'] = asset
        for key, value in values.items():
            if key != 'id':
                setattr(media, key, value)
        clean_instance(media)
        media.save()
        keep.append(media.pk)
    ProjectMedia.objects.filter(project=project).exclude(pk__in=keep).delete()


def audit(actor, item, event):
    ContentAudit.objects.create(actor=actor, profile=item.profile, event=event, revision=item.revision,
                                entity_type=item._meta.model_name, entity_id=item.pk)


@transaction.atomic
def save_project(*, profile, actor, values, item=None, expected_revision=None):
    require_editor(actor)
    values = dict(values)
    if 'profile' in values and values['profile'].pk != profile.pk:
        raise ValidationError('Profile cannot be changed.')
    values.pop('profile', None)
    skills = values.pop('skills', None)
    if skills is not None:
        validate_relations(profile, {'skills': skills})
    categories = values.pop('categories', None)
    if categories is not None:
        validate_relations(profile, {'categories': categories})
    sections = values.pop('sections', None)
    metrics = values.pop('metrics', None)
    links = values.pop('links', None)
    media = values.pop('project_media', None)
    cover_present = 'cover_asset_id' in values
    cover_asset = values.pop('cover_asset_id', None)
    validate_relations(profile, values)

    created = item is None
    if created:
        item = Project(owner=actor, profile=profile, **values)
    else:
        if expected_revision != item.revision:
            raise RevisionConflict
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
    clean_instance(item)
    item.save()

    if skills is not None:
        item.skills.set(skills)
    if categories is not None:
        item.categories.set(categories)
    if sections is not None:
        _sync_sections(item, actor, sections)
    if metrics is not None:
        _sync_metrics(item, metrics)
    if links is not None:
        _sync_links(item, links)
    if media is not None:
        _sync_media(item, actor, media, public_required=is_public(item))
    if cover_present:
        set_cover_media(item, cover_asset, public_required=is_public(item))
    audit(actor, item, 'created' if created else 'updated')
    return item


@transaction.atomic
def archive_project(*, project, actor, expected_revision):
    require_editor(actor)
    if expected_revision != project.revision:
        raise RevisionConflict
    project.status = 'archived'
    project.revision += 1
    project.save(update_fields=['status', 'revision', 'updated_at'])
    audit(actor, project, 'archived')
    return project
