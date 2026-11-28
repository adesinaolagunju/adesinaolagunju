from rest_framework.views import exception_handler as drf_exception_handler

from .middleware import error_body


def exception_handler(exc, context):
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    request = context['request']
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
