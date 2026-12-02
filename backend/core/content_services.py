from django.db import IntegrityError, transaction
from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone

from .models import ContentAudit, ProfileSlug, SiteProfile, SiteSettings, SocialLink


class RevisionConflict(Exception):
    pass


class SlugConflict(Exception):
    pass


def _require_editor(actor):
    if not actor.is_authenticated or not actor.is_active or not actor.is_superuser:
        raise PermissionDenied


def _visible(profile):
    return (profile.status == 'published' and profile.approved
            and profile.publish_at is not None and profile.publish_at <= timezone.now())


def _validate_profile(profile):
    try:
        profile.full_clean()
    except ValidationError as exc:
        if hasattr(exc, 'message_dict') and 'slug' in exc.message_dict:
            raise SlugConflict from exc
        raise


@transaction.atomic
def create_profile(*, actor, **fields):
    _require_editor(actor)
    try:
        profile = SiteProfile(owner=actor, **fields)
        _validate_profile(profile)
        profile.save()
        ProfileSlug.objects.create(profile=profile, slug=profile.slug)
        SiteSettings.objects.get_or_create(profile=profile, defaults={'owner': actor})
        ContentAudit.objects.create(actor=actor, profile=profile, event='created', revision=profile.revision,
                                    entity_type='profile', entity_id=profile.pk)
        return profile
    except IntegrityError as exc:
        raise SlugConflict from exc


@transaction.atomic
def update_profile(*, profile_id, expected_revision, actor, changes):
    _require_editor(actor)
    profile = SiteProfile.objects.select_for_update().get(pk=profile_id)
    if profile.revision != expected_revision:
        raise RevisionConflict
    old_slug = profile.slug
    old_public = _visible(profile)
    for name, value in changes.items():
        if name not in {'slug', 'display_name', 'headline', 'bio', 'status', 'approved', 'publish_at'}:
            raise ValueError('Unsupported field.')
        setattr(profile, name, value)
    profile.revision += 1
    _validate_profile(profile)
    try:
        previous = ProfileSlug.objects.select_for_update().get(profile=profile, slug=old_slug)
        if old_public and not previous.ever_published:
            previous.ever_published = True
            previous.save(update_fields=['ever_published'])
        if old_slug != profile.slug:
            reservation, created = ProfileSlug.objects.get_or_create(slug=profile.slug, defaults={'profile': profile})
            if not created and reservation.profile_id != profile.pk:
                raise SlugConflict
            if not previous.ever_published:
                previous.delete()
        profile.save()
        ContentAudit.objects.create(actor=actor, profile=profile, event='updated', revision=profile.revision,
                                    entity_type='profile', entity_id=profile.pk)
        return profile
    except IntegrityError as exc:
        raise SlugConflict from exc


RELATED_FIELDS = {
    SiteSettings: {'status', 'approved', 'publish_at', 'show_social_links', 'show_resume',
                   'contact_email', 'show_contact_email', 'whatsapp_number', 'show_whatsapp',
                   'location', 'show_location'},
    SocialLink: {'status', 'approved', 'publish_at', 'slug', 'label', 'url', 'position'},
}


@transaction.atomic
def create_related(*, model, profile, actor, **fields):
    _require_editor(actor)
    if model not in RELATED_FIELDS or not set(fields).issubset(RELATED_FIELDS[model]):
        raise ValueError('Unsupported content.')
    content = model(profile=profile, owner=actor, **fields)
    content.full_clean()
    content.save()
    ContentAudit.objects.create(actor=actor, profile=profile, event='created', revision=content.revision,
                                entity_type=model._meta.model_name, entity_id=content.pk)
    return content


@transaction.atomic
def update_related(*, model, content_id, expected_revision, actor, changes):
    _require_editor(actor)
    if model not in RELATED_FIELDS or not set(changes).issubset(RELATED_FIELDS[model]):
        raise ValueError('Unsupported content.')
    content = model.objects.select_for_update().get(pk=content_id)
    if content.revision != expected_revision:
        raise RevisionConflict
    for name, value in changes.items():
        setattr(content, name, value)
    content.revision += 1
    content.full_clean()
    content.save()
    ContentAudit.objects.create(actor=actor, profile=content.profile, event='updated', revision=content.revision,
                                entity_type=model._meta.model_name, entity_id=content.pk)
    return content


@transaction.atomic
def publish_profile_and_settings(*, profile_id, expected_profile_revision, expected_settings_revision, actor):
    _require_editor(actor)
    profile = SiteProfile.objects.select_for_update().get(pk=profile_id)
    if profile.revision != expected_profile_revision:
        raise RevisionConflict
    settings = SiteSettings.objects.select_for_update().filter(profile=profile).first()
    if settings is None:
        if expected_settings_revision is not None:
            raise RevisionConflict
        settings = SiteSettings(profile=profile, owner=actor)
    elif settings.revision != expected_settings_revision:
        raise RevisionConflict

    now = timezone.now()
    old_slug = profile.slug
    old_public = _visible(profile)

    profile.status = 'published'
    profile.approved = True
    profile.publish_at = now
    profile.revision += 1
    _validate_profile(profile)

    settings.status = 'published'
    settings.approved = True
    settings.publish_at = now
    settings.show_resume = settings.show_resume
    settings.show_social_links = settings.show_social_links
    settings.revision += 1
    settings.full_clean()

    try:
        previous = ProfileSlug.objects.select_for_update().get(profile=profile, slug=old_slug)
        if old_public and not previous.ever_published:
            previous.ever_published = True
            previous.save(update_fields=['ever_published'])
        profile.save()
        settings.save()
        ContentAudit.objects.create(actor=actor, profile=profile, event='updated', revision=profile.revision,
                                    entity_type='profile', entity_id=profile.pk)
        ContentAudit.objects.create(actor=actor, profile=profile, event='published_together', revision=settings.revision,
                                    entity_type='sitesettings', entity_id=settings.pk)
        return profile, settings
    except IntegrityError as exc:
        raise SlugConflict from exc
