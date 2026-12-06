import hmac
import logging
import uuid
from datetime import timedelta

import jwt
from django.conf import settings
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission

from .models import AdminSession

audit = logging.getLogger('core.auth')


class InternalOnly(BasePermission):
    def has_permission(self, request, view):
        expected = settings.INTERNAL_AUTH_SECRET
        supplied = request.headers.get('X-Internal-Auth', '')
        return bool(expected and hmac.compare_digest(expected, supplied))


def issue_token(session, kind):
    now = timezone.now()
    access_minutes = max(1, int(getattr(settings, 'ADMIN_ACCESS_TOKEN_MINUTES', 15)))
    refresh_days = max(1, int(getattr(settings, 'ADMIN_REFRESH_TOKEN_DAYS', 30)))
    expires = now + (timedelta(minutes=access_minutes) if kind == 'access' else timedelta(days=refresh_days))
    expires = min(expires, session.expires_at)
    payload = {
        'sub': str(session.user_id), 'sid': str(session.pk), 'type': kind,
        'iat': now, 'exp': expires, 'jti': str(session.refresh_id if kind == 'refresh' else uuid.uuid4()),
    }
    return jwt.encode(payload, settings.JWT_SIGNING_KEY, algorithm='HS256')


def decode_token(token, kind):
    if not settings.JWT_SIGNING_KEY:
        raise AuthenticationFailed('Invalid credentials.')
    try:
        payload = jwt.decode(token, settings.JWT_SIGNING_KEY, algorithms=['HS256'],
                             options={'require': ['sub', 'sid', 'type', 'iat', 'exp', 'jti']})
        if payload['type'] != kind:
            raise ValueError
        uuid.UUID(payload['sid'])
        uuid.UUID(payload['jti'])
        return payload
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise AuthenticationFailed('Invalid credentials.') from None


def active_session(payload, lock=False):
    qs = AdminSession.objects.select_related('user')
    if lock:
        qs = qs.select_for_update()
    try:
        session = qs.get(pk=payload['sid'], user_id=payload['sub'])
    except (AdminSession.DoesNotExist, ValueError, TypeError):
        raise AuthenticationFailed('Invalid credentials.') from None
    if session.revoked_at or session.expires_at <= timezone.now() or not session.user.is_active or not session.user.is_superuser:
        raise AuthenticationFailed('Invalid credentials.')
    return session


class AdminJWTAuthentication(BaseAuthentication):
    def authenticate(self, request):
        header = get_authorization_header(request).split()
        if len(header) != 2 or header[0].lower() != b'bearer':
            raise AuthenticationFailed('Invalid credentials.')
        try:
            token = header[1].decode('ascii')
        except UnicodeDecodeError:
            raise AuthenticationFailed('Invalid credentials.') from None
        session = active_session(decode_token(token, 'access'))
        return session.user, session
