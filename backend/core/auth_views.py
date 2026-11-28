import hmac
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from .authentication import AdminJWTAuthentication, InternalOnly, active_session, audit, decode_token, issue_token
from .models import AdminSession
from .permissions import IsSuperuser


class LoginThrottle(SimpleRateThrottle):
    scope = 'admin_login'
    rate = '10/min'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, trim_whitespace=True)
    password = serializers.CharField(max_length=1024, trim_whitespace=False, write_only=True)


class RefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField(max_length=4096, trim_whitespace=False, write_only=True)


class InternalView(APIView):
    authentication_classes = []
    permission_classes = [InternalOnly]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not settings.JWT_SIGNING_KEY or not settings.INTERNAL_AUTH_SECRET:
            from rest_framework.exceptions import APIException
            raise APIException('Authentication unavailable.')


@extend_schema(exclude=True)
class LoginView(InternalView):
    throttle_classes = [LoginThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(request=request, **serializer.validated_data)
        if not user or not user.is_active or not user.is_superuser:
            audit.warning('admin_login_failed')
            raise AuthenticationFailed('Invalid credentials.')
        session = AdminSession.objects.create(user=user, expires_at=timezone.now() + timedelta(days=7))
        audit.info('admin_login_succeeded user_id=%s', user.pk)
        return Response({'access': issue_token(session, 'access'), 'refresh': issue_token(session, 'refresh')})


@extend_schema(exclude=True)
class RefreshView(InternalView):
    def post(self, request):
        serializer = RefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = decode_token(serializer.validated_data['refresh'], 'refresh')
        replay = False
        with transaction.atomic():
            session = active_session(payload, lock=True)
            if not hmac.compare_digest(str(session.refresh_id), payload['jti']):
                session.revoked_at = timezone.now()
                session.save(update_fields=['revoked_at'])
                replay = True
            else:
                session.refresh_id = uuid.uuid4()
                session.save(update_fields=['refresh_id'])
                access, refresh = issue_token(session, 'access'), issue_token(session, 'refresh')
        if replay:
            audit.warning('admin_refresh_replay user_id=%s', session.user_id)
            raise AuthenticationFailed('Invalid credentials.')
        return Response({'access': access, 'refresh': refresh})


class ProtectedView(APIView):
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [InternalOnly, IsSuperuser]


@extend_schema(exclude=True)
class MeView(ProtectedView):
    def get(self, request):
        return Response({'username': request.user.get_username()})


@extend_schema(exclude=True)
class LogoutView(ProtectedView):
    def post(self, request):
        request.auth.revoked_at = timezone.now()
        request.auth.save(update_fields=['revoked_at'])
        audit.info('admin_logout user_id=%s', request.user.pk)
        return Response(status=204)


@extend_schema(exclude=True)
class RevokeAllView(ProtectedView):
    def post(self, request):
        AdminSession.objects.filter(user=request.user, revoked_at__isnull=True).update(revoked_at=timezone.now())
        audit.info('admin_revoke_all user_id=%s', request.user.pk)
        return Response(status=204)
