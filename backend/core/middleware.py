import uuid

from django.http import JsonResponse
from django.utils import timezone


def error_body(code, message, request_id):
    return {
        'error': {'code': code, 'message': message},
        'request_id': str(request_id),
        'timestamp': timezone.now().isoformat(),
    }


class RequestIDMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.request_id = uuid.uuid4()
        response = self.get_response(request)
        errors = {
            400: ('invalid_request', 'Invalid request.'),
            403: ('permission_denied', 'Permission denied.'),
            404: ('not_found', 'Resource not found.'),
            405: ('method_not_allowed', 'Method not allowed.'),
            500: ('server_error', 'An unexpected error occurred.'),
        }
        if request.path.startswith('/api/v1/') and response.status_code in errors and not hasattr(response, 'data'):
            code, message = errors[response.status_code]
            response = JsonResponse(error_body(code, message, request.request_id), status=response.status_code)
        response['X-Request-ID'] = str(request.request_id)
        # The website is indexed, not the API: every API response (public JSON included) asks crawlers not to index it.
        if request.path.startswith('/api/v1/'):
            response['X-Robots-Tag'] = 'noindex, nofollow'
        return response
