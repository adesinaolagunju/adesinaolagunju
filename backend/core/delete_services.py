from django.db import transaction
from django.db.models import ProtectedError, RestrictedError
from rest_framework.exceptions import ValidationError

from .errors import Conflict, DeleteBlocked
from .models import ContentAudit, MediaUsage


def _truthy(value):
    return value in (True, 1, '1', 'true')


def permanent_requested(request):
    """Return True only for an explicitly confirmed permanent-delete request."""
    data = getattr(request, 'data', None) or {}
    value = data.get('permanent', False)
    if value in (False, None, '', 0, '0', 'false'):
        return False
    if not _truthy(value):
        raise ValidationError('Invalid permanent deletion flag.')
    if not _truthy(data.get('confirm')):
        raise ValidationError('Permanent deletion requires explicit confirmation.')
    return True


@transaction.atomic
def delete_permanently(*, item, actor, expected_revision):
    """Hard-delete one content item and its media references.

    The caller must already have locked the row and confirmed the request is
    explicit. PROTECT/RESTRICT relations are reported as a clear conflict so
    the editor can remove or reassign the dependent content first.
    """
    if expected_revision != item.revision:
        raise Conflict
    profile = item.profile
    entity_type = item._meta.model_name
    entity_id = item.pk
    revision = item.revision
    MediaUsage.objects.filter(content_type=item._meta.label_lower, object_id=entity_id).delete()
    try:
        item.delete()
    except (ProtectedError, RestrictedError) as exc:
        objects = getattr(exc, 'protected_objects', None) or getattr(exc, 'restricted_objects', None) or []
        labels = sorted({str(obj._meta.verbose_name_plural) for obj in objects if hasattr(obj, '_meta')})
        relation = ', '.join(labels) if labels else 'other content'
        raise DeleteBlocked(
            f'This item is still referenced by {relation}. Remove or reassign those items before deleting it permanently.'
        ) from None
    ContentAudit.objects.create(actor=actor, profile=profile, event='deleted', revision=revision,
                                entity_type=entity_type, entity_id=entity_id)
