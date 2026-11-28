from django.db import connection
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .middleware import error_body
from .serializers import ErrorSerializer, HealthSerializer


class LiveView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: HealthSerializer})
    def get(self, request):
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
