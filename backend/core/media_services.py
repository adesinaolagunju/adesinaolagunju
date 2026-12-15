import hashlib
import io
import re
import uuid
import warnings

import cloudinary.uploader
from django.conf import settings
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, transaction
from PIL import Image, ImageOps, UnidentifiedImageError

from .models import MediaAsset

MAX_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 20_000_000
MAX_DIMENSION = 10_000
FORMATS = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}


class DuplicateMedia(Exception):
    """The same image (by checksum) is already in the library with this visibility."""

    def __init__(self, checksum='', visibility=''):
        super().__init__('Duplicate media.')
        self.checksum = checksum
        self.visibility = visibility


class ProviderFailure(Exception):
    pass


class MediaInUse(Exception):
    pass


class RevisionConflict(Exception):
    pass


def _require_superuser(actor):
    if not actor.is_authenticated or not actor.is_active or not actor.is_superuser:
        raise PermissionDenied


def _config():
    if not (settings.CLOUDINARY_CLOUD_NAME and settings.CLOUDINARY_API_KEY and settings.CLOUDINARY_API_SECRET):
        raise ProviderFailure
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', settings.CLOUDINARY_CLOUD_NAME):
        raise ProviderFailure
    return {'cloud_name': settings.CLOUDINARY_CLOUD_NAME, 'api_key': settings.CLOUDINARY_API_KEY,
            'api_secret': settings.CLOUDINARY_API_SECRET, 'timeout': 15}


def public_url(asset):
    if asset.visibility != 'public' or asset.upload_status != 'ready':
        return None
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', settings.CLOUDINARY_CLOUD_NAME):
        return None
    if not re.fullmatch(r'personal-brand/media/[a-f0-9]{32}', asset.public_id) or asset.format not in FORMATS.values():
        return None
    return f'https://res.cloudinary.com/{settings.CLOUDINARY_CLOUD_NAME}/image/upload/{asset.public_id}.{asset.format}'


def normalize_image(upload):
    raw = upload.read(MAX_BYTES + 1)
    if not raw or len(raw) > MAX_BYTES:
        raise ValidationError('Image must be between 1 byte and 8 MiB.')
    digest = hashlib.sha256(raw).hexdigest()
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw)) as source:
                fmt = FORMATS.get(source.format)
                width, height = source.size
                if (not fmt or width < 1 or height < 1 or width > MAX_DIMENSION or height > MAX_DIMENSION
                        or width * height > MAX_PIXELS or getattr(source, 'n_frames', 1) != 1):
                    raise ValidationError('Unsupported image or dimensions.')
                source.load()
                image = ImageOps.exif_transpose(source)
                mode = 'RGBA' if 'A' in image.getbands() and fmt != 'jpg' else 'RGB'
                image = image.convert(mode)
                # Copy pixels into a fresh image so EXIF, ICC and other metadata are not forwarded.
                clean = Image.new(mode, image.size)
                clean.paste(image)
                output = io.BytesIO()
                clean.save(output, format={'jpg': 'JPEG', 'png': 'PNG', 'webp': 'WEBP'}[fmt])
                encoded = output.getvalue()
                if len(encoded) > MAX_BYTES:
                    raise ValidationError('Normalized image exceeds 8 MiB.')
                return encoded, digest, clean.width, clean.height, fmt, len(encoded)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombWarning, Image.DecompressionBombError):
        raise ValidationError('Unsupported or invalid image.') from None


def upload_media(*, actor, upload, alt, caption='', credit='', visibility='public', focal_x=0.5, focal_y=0.5):
    _require_superuser(actor)
    if visibility not in ('private', 'public') or not alt.strip() or len(alt) > 250:
        raise ValidationError('Provide valid visibility and alt text.')
    if len(caption) > 500 or len(credit) > 250 or not (0 <= focal_x <= 1 and 0 <= focal_y <= 1):
        raise ValidationError('Invalid metadata.')
    data, checksum, width, height, fmt, size = normalize_image(upload)
    config = _config()
    try:
        with transaction.atomic():
            asset = MediaAsset.objects.create(
                owner=actor, public_id=f'personal-brand/media/{uuid.uuid4().hex}', width=width, height=height,
                format=fmt, size=size, alt=alt.strip(), caption=caption, credit=credit,
                visibility=visibility, checksum=checksum, focal_x=focal_x, focal_y=focal_y,
            )
    except IntegrityError:
        asset = MediaAsset.objects.filter(checksum=checksum, visibility=visibility, upload_status='failed').first()
        if not asset or not MediaAsset.objects.filter(pk=asset.pk, upload_status='failed').update(
            upload_status='pending', alt=alt.strip(), caption=caption, credit=credit, focal_x=focal_x, focal_y=focal_y,
        ):
            raise DuplicateMedia(checksum, visibility) from None
    delivery_type = 'authenticated' if visibility == 'private' else 'upload'
    try:
        result = cloudinary.uploader.upload(
            io.BytesIO(data), public_id=asset.public_id, resource_type='image', type=delivery_type,
            overwrite=False, use_filename=False, unique_filename=False, **config,
        )
        if result.get('public_id') != asset.public_id or result.get('resource_type') != 'image' or result.get('type') != delivery_type:
            raise ProviderFailure
        asset.upload_status = 'ready'
        asset.save(update_fields=['upload_status', 'updated_at'])
    except Exception:
        asset.upload_status = 'failed'
        asset.save(update_fields=['upload_status', 'updated_at'])
        raise ProviderFailure from None
    return asset


# Cloudinary delivery types: public assets are served as `upload`, private ones as `authenticated`.
DELIVERY_TYPES = {'public': 'upload', 'private': 'authenticated'}


def _rename_delivery(public_id, from_type, to_type, config, *, best_effort=False):
    """Move one asset between delivery types without changing its public_id."""
    try:
        result = cloudinary.uploader.rename(
            public_id, public_id, resource_type='image', type=from_type, to_type=to_type,
            overwrite=True, invalidate=True, **config,
        )
        if result.get('public_id') != public_id or result.get('type') != to_type:
            raise ProviderFailure
    except Exception:
        if best_effort:
            return
        raise ProviderFailure from None


@transaction.atomic
def change_media_visibility(*, actor, asset_id, expected_revision, visibility):
    """Switch an asset between public and private delivery.

    Cloudinary is called before the database is written. If the provider call fails, nothing is
    saved. If the database write fails after Cloudinary succeeded, the move is reversed on a
    best-effort basis and the error is re-raised.
    """
    _require_superuser(actor)
    if visibility not in DELIVERY_TYPES:
        raise ValidationError('Visibility must be public or private.')
    asset = MediaAsset.objects.select_for_update().get(pk=asset_id)
    if asset.revision != expected_revision:
        raise RevisionConflict
    if asset.upload_status != 'ready' or asset.resource_type != 'image':
        raise ValidationError('Only a ready image can change visibility.')
    if not re.fullmatch(r'personal-brand/media/[a-f0-9]{32}', asset.public_id):
        raise ProviderFailure
    if asset.visibility == visibility:
        return asset
    config = _config()
    old_type, new_type = DELIVERY_TYPES[asset.visibility], DELIVERY_TYPES[visibility]
    _rename_delivery(asset.public_id, old_type, new_type, config)
    try:
        asset.visibility = visibility
        asset.revision += 1
        asset.save(update_fields=['visibility', 'revision', 'updated_at'])
    except Exception:
        _rename_delivery(asset.public_id, new_type, old_type, config, best_effort=True)
        raise
    return asset


@transaction.atomic
def delete_media(*, actor, asset_id):
    _require_superuser(actor)
    asset = MediaAsset.objects.select_for_update().get(pk=asset_id)
    if asset.usages.exists():
        raise MediaInUse
    config = _config()
    try:
        result = cloudinary.uploader.destroy(
            asset.public_id, resource_type='image', type='authenticated' if asset.visibility == 'private' else 'upload',
            invalidate=True, **config,
        )
        if result.get('result') not in ('ok', 'not found'):
            raise ProviderFailure
    except Exception:
        raise ProviderFailure from None
    asset.delete()


@transaction.atomic
def update_media_details(*, actor, asset_id, expected_revision, alt, caption='', credit='', focal_x=0.5, focal_y=0.5):
    _require_superuser(actor)
    if not alt or not str(alt).strip() or len(str(alt)) > 250:
        raise ValidationError('Provide valid alt text.')
    caption = '' if caption is None else str(caption)
    credit = '' if credit is None else str(credit)
    if len(caption) > 500 or len(credit) > 250:
        raise ValidationError('Invalid metadata.')
    try:
        focal_x = float(focal_x)
        focal_y = float(focal_y)
    except (TypeError, ValueError):
        raise ValidationError('Invalid focal point.') from None
    if not (0 <= focal_x <= 1 and 0 <= focal_y <= 1):
        raise ValidationError('Invalid focal point.')
    asset = MediaAsset.objects.select_for_update().get(pk=asset_id)
    if asset.revision != expected_revision:
        raise RevisionConflict
    asset.alt = str(alt).strip()
    asset.caption = caption
    asset.credit = credit
    asset.focal_x = focal_x
    asset.focal_y = focal_y
    asset.revision += 1
    asset.save(update_fields=['alt', 'caption', 'credit', 'focal_x', 'focal_y', 'revision', 'updated_at'])
    return asset
