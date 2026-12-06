import hashlib
import hmac
import logging
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.hashers import check_password
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, Throttled
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from .analytics import record_admin_audit
from .authentication import AdminJWTAuthentication, InternalOnly, active_session, audit, decode_token, issue_token
from .models import AdminRecoveryCode, AdminSession, AdminTwoFactor
from .permissions import IsSuperuser
from .totp import (consume_recovery_code, decrypt_secret, encrypt_secret, generate_recovery_codes,
                   generate_secret, hash_recovery_code, normalize_recovery_code, normalize_totp_code,
                   provision_uri, verify_totp)

audit_log = logging.getLogger('core.analytics')


class LoginThrottle(SimpleRateThrottle):
    scope = 'admin_login'
    rate = '10/min'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, trim_whitespace=True)
    password = serializers.CharField(max_length=1024, trim_whitespace=False, write_only=True)
    code = serializers.CharField(max_length=64, trim_whitespace=False, required=False, allow_blank=True, write_only=True)


class RefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField(max_length=4096, trim_whitespace=False, write_only=True)


class CodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=64, trim_whitespace=False, write_only=True)


class PasswordSerializer(serializers.Serializer):
    password = serializers.CharField(max_length=1024, trim_whitespace=False, write_only=True)


class PasswordCodeSerializer(serializers.Serializer):
    password = serializers.CharField(max_length=1024, trim_whitespace=False, write_only=True)
    code = serializers.CharField(max_length=64, trim_whitespace=False, write_only=True)


class SessionRevokeSerializer(serializers.Serializer):
    session_id = serializers.UUIDField()


class InternalView(APIView):
    authentication_classes = []
    permission_classes = [InternalOnly]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not settings.JWT_SIGNING_KEY or not settings.INTERNAL_AUTH_SECRET:
            from rest_framework.exceptions import APIException
            raise APIException('Authentication unavailable.')


def _attempt_key(request, identity):
    raw = f'{identity.lower()}:{request.META.get("REMOTE_ADDR", "")}'.encode('utf-8')
    digest = hmac.new(settings.SECRET_KEY.encode('utf-8'), raw, hashlib.sha256).hexdigest()
    return f'admin_2fa_attempt:{digest}'


def _check_second_factor_budget(request, identity):
    """Best-effort process/shared-cache budget for second-factor attempts."""
    key = _attempt_key(request, identity)
    attempts = cache.get(key, 0)
    if attempts >= settings.ADMIN_TOTP_ATTEMPT_LIMIT:
        return False
    cache.set(key, attempts + 1, 60)
    return True


def _clear_second_factor_budget(request, identity):
    cache.delete(_attempt_key(request, identity))


def _verify_second_factor(two_factor, code):
    """Verify a TOTP or unused recovery code and record one-time state."""
    if normalize_recovery_code(code):
        with transaction.atomic():
            locked = AdminTwoFactor.objects.select_for_update().get(pk=two_factor.pk)
            return consume_recovery_code(locked, code)
    if normalize_totp_code(code):
        try:
            with transaction.atomic():
                locked = AdminTwoFactor.objects.select_for_update().get(pk=two_factor.pk)
                secret = decrypt_secret(locked.secret_ciphertext)
                step = verify_totp(secret, code, last_step=locked.last_totp_step)
                if step is None:
                    return False
                locked.last_totp_step = step
                locked.save(update_fields=['last_totp_step'])
                return True
        except ValueError:
            audit.warning('admin_2fa_secret_unreadable user_id=%s', two_factor.user_id)
            return False
    return False


@extend_schema(exclude=True)
class LoginView(InternalView):
    throttle_classes = [LoginThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(request=request, username=serializer.validated_data['username'],
                            password=serializer.validated_data['password'])
        if not user or not user.is_active or not user.is_superuser:
            audit.warning('admin_login_failed')
            raise AuthenticationFailed('Invalid credentials.')
        two_factor = AdminTwoFactor.objects.filter(user=user, enabled=True).first()
        if two_factor:
            code = serializer.validated_data.get('code', '')
            if not code:
                return Response({'two_factor_required': True})
            if not _check_second_factor_budget(request, user.get_username()):
                raise Throttled()
            if not _verify_second_factor(two_factor, code):
                audit.warning('admin_2fa_failed user_id=%s', user.pk)
                raise AuthenticationFailed('Invalid credentials.')
            _clear_second_factor_budget(request, user.get_username())
        session_days = max(1, int(getattr(settings, 'ADMIN_SESSION_DAYS', 30)))
        session = AdminSession.objects.create(user=user, expires_at=timezone.now() + timedelta(days=session_days))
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
    """Admin gate with one bounded audit hook for every successful or failed mutation."""
    authentication_classes = [AdminJWTAuthentication]
    permission_classes = [InternalOnly, IsSuperuser]
    audit_action = None
    audit_object_type = None
    audit_object_id = None

    def dispatch(self, request, *args, **kwargs):
        response = None
        try:
            response = super().dispatch(request, *args, **kwargs)
            return response
        finally:
            if request.method not in ('GET', 'HEAD', 'OPTIONS'):
                self._record_mutation(request, kwargs, response)

    def _record_mutation(self, request, kwargs, response):
        actor = getattr(request, 'user', None)
        if not actor or not getattr(actor, 'is_authenticated', False):
            return
        url_name = getattr(getattr(request, 'resolver_match', None), 'url_name', '') or type(self).__name__
        object_type = self.audit_object_type
        object_id = self.audit_object_id
        action = self.audit_action or f"{request.method.lower()}:{url_name}"
        if not object_type:
            for key in ('pk', 'id', 'slug', 'kind', 'resource', 'action'):
                if key in kwargs:
                    object_type, object_id = key, str(kwargs[key])[:120]
                    break
        if not object_type:
            profile = request.query_params.get('profile', '') if hasattr(request, 'query_params') else ''
            object_type = 'profile' if profile.isdigit() else 'request'
            object_id = profile[:120]
        if not object_id and response is not None:
            data = getattr(response, 'data', None)
            if isinstance(data, dict):
                object_id = str(data.get('id') or data.get('pk') or '')[:120]
        status = getattr(response, 'status_code', 500)
        outcome = 'success' if status < 400 else 'client_error' if status < 500 else 'server_error'
        try:
            record_admin_audit(actor=actor, action=action, object_type=object_type, object_id=object_id,
                               metadata={'status_code': status, 'outcome': outcome})
        except Exception:
            # Never turn a committed content mutation into a failure because of audit storage.
            audit_log.exception('admin_audit_write_failed')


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


@extend_schema(exclude=True)
class SecurityOverviewView(ProtectedView):
    def get(self, request):
        two_factor = AdminTwoFactor.objects.filter(user=request.user).first()
        now = timezone.now()
        sessions = AdminSession.objects.filter(
            user=request.user, revoked_at__isnull=True, expires_at__gt=now,
        ).order_by('-created_at')[:20]
        return Response({
            'two_factor_enabled': bool(two_factor and two_factor.enabled),
            'pending_two_factor': bool(two_factor and not two_factor.enabled),
            'recovery_codes_remaining': two_factor.recovery_codes.filter(used_at__isnull=True).count() if two_factor else 0,
            'sessions': [{
                'id': str(session.pk),
                'created_at': session.created_at.isoformat(),
                'expires_at': session.expires_at.isoformat(),
                'current': session.pk == request.auth.pk,
            } for session in sessions],
        })


@extend_schema(exclude=True)
class SessionRevokeView(ProtectedView):
    audit_action = 'admin:session-revoke'

    def post(self, request):
        serializer = SessionRevokeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = AdminSession.objects.filter(
            pk=serializer.validated_data['session_id'], user=request.user, revoked_at__isnull=True,
        ).update(revoked_at=timezone.now())
        if not updated:
            raise serializers.ValidationError('Session is not available.')
        audit.info('admin_session_revoked user_id=%s', request.user.pk)
        return Response(status=204)


@extend_schema(exclude=True)
class TwoFactorSetupView(ProtectedView):
    audit_action = 'admin:two-factor-setup'

    def post(self, request):
        serializer = PasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not check_password(serializer.validated_data['password'], request.user.password):
            raise AuthenticationFailed('Invalid credentials.')
        if AdminTwoFactor.objects.filter(user=request.user, enabled=True).exists():
            raise serializers.ValidationError('Disable the current enrollment before replacing it.')
        secret = generate_secret()
        codes = generate_recovery_codes()
        with transaction.atomic():
            enrollment, _ = AdminTwoFactor.objects.update_or_create(
                user=request.user,
                defaults={'secret_ciphertext': encrypt_secret(secret), 'enabled': False,
                          'enabled_at': None, 'last_totp_step': None},
            )
            enrollment.recovery_codes.all().delete()
            AdminRecoveryCode.objects.bulk_create([
                AdminRecoveryCode(two_factor=enrollment, code_hash=hash_recovery_code(code))
                for code in codes
            ])
        # Plaintext is returned exactly once. The audit hook stores status only.
        return Response({'secret': secret, 'otpauth_uri': provision_uri(secret, request.user.get_username()),
                         'recovery_codes': codes})


@extend_schema(exclude=True)
class TwoFactorEnableView(ProtectedView):
    audit_action = 'admin:two-factor-enable'

    def post(self, request):
        serializer = CodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enrollment = AdminTwoFactor.objects.filter(user=request.user, enabled=False).first()
        if not enrollment:
            raise serializers.ValidationError('No pending enrollment.')
        try:
            secret = decrypt_secret(enrollment.secret_ciphertext)
        except ValueError:
            raise serializers.ValidationError('Enrollment is unavailable.') from None
        step = verify_totp(secret, serializer.validated_data['code'])
        if step is None:
            raise AuthenticationFailed('Invalid credentials.')
        with transaction.atomic():
            locked = AdminTwoFactor.objects.select_for_update().get(pk=enrollment.pk, enabled=False)
            locked.enabled = True
            locked.enabled_at = timezone.now()
            # The enrollment code is not an authentication. Leave replay tracking
            # unset so the current six-digit code can still be used once to sign in.
            locked.save(update_fields=['enabled', 'enabled_at'])
        audit.info('admin_2fa_enabled user_id=%s', request.user.pk)
        return Response(status=204)


@extend_schema(exclude=True)
class TwoFactorDisableView(ProtectedView):
    audit_action = 'admin:two-factor-disable'

    def post(self, request):
        serializer = PasswordCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not check_password(serializer.validated_data['password'], request.user.password):
            raise AuthenticationFailed('Invalid credentials.')
        enrollment = AdminTwoFactor.objects.filter(user=request.user, enabled=True).first()
        if not enrollment or not _verify_second_factor(enrollment, serializer.validated_data['code']):
            raise AuthenticationFailed('Invalid credentials.')
        with transaction.atomic():
            locked = AdminTwoFactor.objects.select_for_update().get(pk=enrollment.pk)
            locked.enabled = False
            locked.enabled_at = None
            locked.last_totp_step = None
            locked.secret_ciphertext = ''
            locked.save(update_fields=['enabled', 'enabled_at', 'last_totp_step', 'secret_ciphertext'])
            locked.recovery_codes.all().delete()
        audit.warning('admin_2fa_disabled user_id=%s', request.user.pk)
        return Response(status=204)


@extend_schema(exclude=True)
class TwoFactorRecoveryCodesView(ProtectedView):
    audit_action = 'admin:two-factor-recovery-codes'

    def post(self, request):
        serializer = PasswordCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not check_password(serializer.validated_data['password'], request.user.password):
            raise AuthenticationFailed('Invalid credentials.')
        enrollment = AdminTwoFactor.objects.filter(user=request.user, enabled=True).first()
        if not enrollment or not _verify_second_factor(enrollment, serializer.validated_data['code']):
            raise AuthenticationFailed('Invalid credentials.')
        codes = generate_recovery_codes()
        with transaction.atomic():
            locked = AdminTwoFactor.objects.select_for_update().get(pk=enrollment.pk)
            locked.recovery_codes.all().delete()
            AdminRecoveryCode.objects.bulk_create([
                AdminRecoveryCode(two_factor=locked, code_hash=hash_recovery_code(code))
                for code in codes
            ])
        audit.info('admin_2fa_recovery_regenerated user_id=%s', request.user.pk)
        return Response({'recovery_codes': codes})
