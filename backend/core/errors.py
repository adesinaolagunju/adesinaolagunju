from rest_framework.exceptions import APIException, ValidationError
from rest_framework.views import exception_handler as drf_exception_handler

from .middleware import error_body
from .validation import normalize_validation_error


class Conflict(APIException):
    status_code = 409
    default_detail = 'The content has changed or the slug is unavailable.'
    default_code = 'conflict'


class DeleteBlocked(APIException):
    status_code = 409
    default_detail = 'This item is still referenced by other content.'
    default_code = 'delete_blocked'


# Phase 6a: every admin endpoint reports field-level validation failures. The top-level `code` and `fields`
# stay as they were (existing callers read them); the same data is also under `error`, in the shape the
# Studio uses: {"error": {"code": "validation", "message": "...", "fields": {...}}}.
ADMIN_PATH_PREFIX = '/api/v1/admin/'


def _wants_field_errors(request):
    path = getattr(request, 'path', '')
    return path.startswith(ADMIN_PATH_PREFIX)


def exception_handler(exc, context):
    request = context['request']
    if isinstance(exc, ValidationError) and _wants_field_errors(request):
        response = drf_exception_handler(exc, context)
        if response is None:
            return None
        from django.utils import timezone
        data = normalize_validation_error(exc)
        fields = data.get('fields') or {}
        data['error'] = {'code': 'validation', 'message': 'Please correct the highlighted fields.' if fields else 'Invalid request.',
                         'fields': fields}
        data['request_id'] = str(request.request_id)
        data['timestamp'] = timezone.now().isoformat()
        response.data = data
        return response
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    if getattr(exc, 'default_code', '') in ('delete_blocked', 'conflict'):
        default = 'This item is still referenced by other content.' if exc.default_code == 'delete_blocked' else 'The content has changed or the slug is unavailable.'
        detail = str(getattr(exc, 'detail', '') or default)
        response.data = error_body(exc.default_code, detail, request.request_id)
        return response
    code = getattr(exc, 'default_code', 'error')
    if response.status_code == 400:
        message = 'Invalid request.'
    elif response.status_code == 404:
        message = 'Resource not found.'
    elif response.status_code == 405:
        message = 'Method not allowed.'
    elif response.status_code in (401, 403):
        message = 'Permission denied.'
    else:
        message = 'Request could not be completed.'
    response.data = error_body(code, message, request.request_id)
    return response
