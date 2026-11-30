from urllib.parse import urlsplit

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils.text import slugify

from .models import (Credential, Experience, MediaAsset, MediaUsage, Skill, CareerOrganization,
                     partial_date_bounds, validate_lines, validate_partial_date)


class CredentialImportError(Exception):
    pass


def require_editor(actor):
    if not actor.is_authenticated or not actor.is_active or not actor.is_superuser:
        raise PermissionDenied


def clean_instance(instance):
    try:
        instance.full_clean()
    except ValidationError:
        raise ValidationError('Invalid career content.') from None


def safe_url(value, *, required=False):
    if not value:
        if required:
            raise ValidationError('A verified URL is required.')
        return ''
    try:
        parsed = urlsplit(value)
    except ValueError:
        raise ValidationError('The URL is invalid.') from None
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
        raise ValidationError('Use an HTTP(S) URL without credentials.')
    return value


def experience_bounds(item):
    start = partial_date_bounds(item.start_precision, item.start_year, item.start_month, item.start_day)
    end = None if item.is_current else partial_date_bounds(
        item.end_precision, item.end_year, item.end_month, item.end_day, end=True,
    )
    return start, end


def find_overlaps(items):
    """Return {experience_id: [other experience ids]} using stated date precision only."""
    dated = []
    for item in items:
        start, end = experience_bounds(item)
        if start:
            dated.append((item, start, end))
    overlaps = {item.pk: [] for item in items}
    for index, (item, start, end) in enumerate(dated):
        for other, other_start, other_end in dated[index + 1:]:
            if start <= (other_end or other_start) and other_start <= (end or start):
                overlaps[item.pk].append(other.pk)
                overlaps[other.pk].append(item.pk)
    return overlaps


def resolve_media(asset_id, *, role, public_required):
    if asset_id in (None, ''):
        return None
    asset = MediaAsset.objects.filter(pk=asset_id, upload_status='ready').first()
    if not asset:
        raise ValidationError('Choose a ready image from the media library.')
    if public_required and asset.visibility != 'public':
        raise ValidationError('Public content requires a ready public image.')
    if role == 'certificate' and asset.resource_type != 'image':
        raise ValidationError('A certificate image is required.')
    return asset


@transaction.atomic
def set_media_usage(content, asset_id, *, role, public_required):
    asset = resolve_media(asset_id, role=role, public_required=public_required)
    content_type = content._meta.label_lower
    MediaUsage.objects.filter(content_type=content_type, object_id=content.pk, role=role).delete()
    if asset:
        MediaUsage.objects.create(asset=asset, content_type=content_type, object_id=content.pk, role=role)


def _import_date(value, field):
    if not isinstance(value, dict):
        raise CredentialImportError(f'{field} must be an object with precision and date components.')
    allowed = {'precision', 'year', 'month', 'day'}
    if not set(value).issubset(allowed):
        raise CredentialImportError(f'{field} contains unsupported fields.')
    precision = value.get('precision', '')
    year, month, day = value.get('year'), value.get('month'), value.get('day')
    try:
        validate_partial_date(precision, year, month, day, field)
    except ValidationError as exc:
        raise CredentialImportError('; '.join(exc.messages)) from None
    if not precision:
        raise CredentialImportError(f'{field} requires a precision.')
    return precision, year, month, day


@transaction.atomic
def import_credentials(*, actor, profile, entries, dry_run=False):
    """Import draft credentials from an explicit JSON list; never publishes content."""
    require_editor(actor)
    if not isinstance(entries, list) or len(entries) > 500:
        raise CredentialImportError('Provide a JSON list of at most 500 credentials.')

    known_skills = {item.slug: item for item in Skill.objects.filter(profile=profile)}
    known_organizations = {item.slug: item for item in CareerOrganization.objects.filter(profile=profile)}
    seen = set()
    created, skipped = 0, 0

    for index, entry in enumerate(entries, 1):
        if not isinstance(entry, dict):
            raise CredentialImportError(f'Credential {index} must be an object.')
        allowed = {'title', 'slug', 'issuer', 'issuer_name', 'credential_id', 'credential_type', 'description',
                   'issued', 'expires', 'verified_url', 'verification_status', 'evidence', 'skills'}
        if not set(entry).issubset(allowed):
            raise CredentialImportError(f'Credential {index} contains unsupported fields.')
        title = str(entry.get('title', '')).strip()
        if not title or len(title) > 200:
            raise CredentialImportError(f'Credential {index} needs a title of at most 200 characters.')
        slug = str(entry.get('slug') or slugify(title)).strip()
        if not slug or len(slug) > 120 or not slug.replace('-', '').replace('_', '').isalnum():
            raise CredentialImportError(f'Credential {index} has an invalid slug.')
        if slug in seen or Credential.objects.filter(profile=profile, slug=slug).exists():
            skipped += 1
            continue
        seen.add(slug)

        issuer_slug = entry.get('issuer')
        organization = known_organizations.get(issuer_slug) if issuer_slug else None
        if issuer_slug and not organization:
            raise CredentialImportError(f'Credential {index} refers to an unknown issuer.')
        issuer_name = str(entry.get('issuer_name', '')).strip()
        if not organization and not issuer_name:
            raise CredentialImportError(f'Credential {index} needs an issuer name or organization slug.')

        precision, year, month, day = _import_date(entry.get('issued'), f'Credential {index} issued')
        expires = entry.get('expires')
        expiry_values = _import_date(expires, f'Credential {index} expires') if expires else ('', None, None, None)

        evidence = entry.get('evidence', [])
        try:
            validate_lines(evidence, f'Credential {index} evidence')
        except ValidationError as exc:
            raise CredentialImportError('; '.join(exc.messages)) from None

        try:
            url = safe_url(entry.get('verified_url', ''))
        except ValidationError as exc:
            raise CredentialImportError('; '.join(exc.messages)) from None

        status = entry.get('verification_status', 'unverified')
        if status not in ('unverified', 'verified'):
            raise CredentialImportError(f'Credential {index} has an invalid verification status.')
        if status == 'verified' and not url:
            raise CredentialImportError(f'Credential {index} cannot be verified without a URL.')

        skill_slugs = entry.get('skills', [])
        if not isinstance(skill_slugs, list) or any(not isinstance(value, str) for value in skill_slugs):
            raise CredentialImportError(f'Credential {index} skills must be a list of slugs.')
        matched_skills = []
        for value in skill_slugs:
            skill = known_skills.get(value)
            if not skill:
                raise CredentialImportError(f'Credential {index} refers to an unknown skill.')
            matched_skills.append(skill)

        if dry_run:
            created += 1
            continue

        credential = Credential(
            profile=profile, owner=actor, title=title, slug=slug, organization=organization,
            issuer_name=issuer_name, credential_id=str(entry.get('credential_id', '')).strip()[:200],
            credential_type=str(entry.get('credential_type', '')).strip()[:80],
            description=str(entry.get('description', '')), achievements=list(evidence),
            verification_status=status, verified_url=url,
            issued_precision=precision, issued_year=year, issued_month=month, issued_day=day,
            expires_precision=expiry_values[0], expires_year=expiry_values[1],
            expires_month=expiry_values[2], expires_day=expiry_values[3],
            status='draft', approved=False, publish_at=None,
        )
        try:
            clean_instance(credential)
        except ValidationError as exc:
            raise CredentialImportError('; '.join(exc.messages)) from None
        credential.save()
        if matched_skills:
            credential.skills.set(matched_skills)
        created += 1

    return {'created': created, 'skipped': skipped, 'dry_run': bool(dry_run)}
