import logging

from django.db import connection
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .middleware import error_body
from .serializers import ErrorSerializer, HealthSerializer

logger = logging.getLogger(__name__)


def root(request):
    return HttpResponse('Welcome to Adesina Olagunju Personal Brand', content_type='text/plain; charset=utf-8')


def touch_database():
    """Run one trivial query so an idle hosted database still sees activity.

    Free-tier providers pause databases that receive no user queries for about a
    week. The query reads no application data and failure is never fatal: the
    caller still reports the process as alive.
    """
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
    except Exception as error:
        logger.warning('Database keepalive touch failed: %s', type(error).__name__)


class LiveView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: HealthSerializer})
    def get(self, request):
        touch_database()
        return Response(HealthSerializer({
            'status': 'ok', 'timestamp': timezone.now(), 'request_id': request.request_id,
        }).data)


class ReadyView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: HealthSerializer, 503: ErrorSerializer})
    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
        except Exception:
            return Response(error_body('not_ready', 'Service is not ready.', request.request_id), status=503)
        return Response(HealthSerializer({
            'status': 'ok', 'timestamp': timezone.now(), 'request_id': request.request_id,
        }).data)


def robots(request):
    """The API host's robots.txt: no crawler may fetch it. Only the frontend is indexed."""
    return HttpResponse('User-agent: *\nDisallow: /\n', content_type='text/plain; charset=utf-8')
