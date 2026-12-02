from rest_framework.exceptions import APIException, ValidationError
from rest_framework.views import exception_handler as drf_exception_handler

from .middleware import error_body
from .validation import normalize_validation_error


class Conflict(APIException):
    status_code = 409
    default_detail = 'The content has changed or the slug is unavailable.'
    default_code = 'conflict'



FIELD_ERROR_PATH_PREFIXES = (
    '/api/v1/admin/profiles',
    '/api/v1/admin/identity',
    '/api/v1/admin/social-links',
)


def _wants_field_errors(request):
    path = getattr(request, 'path', '')
    return path.startswith(FIELD_ERROR_PATH_PREFIXES)


def exception_handler(exc, context):
    request = context['request']
    if isinstance(exc, ValidationError) and _wants_field_errors(request):
        response = drf_exception_handler(exc, context)
        if response is None:
            return None
        from django.utils import timezone
        data = normalize_validation_error(exc)
        data['request_id'] = str(request.request_id)
        data['timestamp'] = timezone.now().isoformat()
        response.data = data
        return response
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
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
