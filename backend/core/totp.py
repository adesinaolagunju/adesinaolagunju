"""Time-based one-time passwords and recovery codes for the admin account.

Secrets are encrypted at rest with a key derived from the two independent
server-side signing secrets. Recovery codes are hashed with Django's password
hasher and displayed only once at creation. No TOTP secret or plaintext
recovery code is logged or returned after provisioning.
"""

import base64
import hashlib
import hmac
import re
import secrets
import struct
from urllib.parse import quote, urlencode

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.utils import timezone

ISSUER = 'Personal Brand Studio'
PERIOD = 30
DIGITS = 6
RECOVERY_COUNT = 10
_BASE32 = re.compile(r'^[A-Z2-7]{16,64}$')
_TOTP = re.compile(r'^\d{6}$')
_RECOVERY = re.compile(r'^[0-9A-F]{12}$')


def _fernet():
    material = f'{settings.SECRET_KEY}\x00{settings.JWT_SIGNING_KEY}'.encode('utf-8')
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=b'core.totp.v1',
               info=b'admin-two-factor-secret').derive(material)
    return Fernet(base64.urlsafe_b64encode(key))


def generate_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode('ascii').rstrip('=')


def encrypt_secret(secret):
    if not _BASE32.fullmatch(secret):
        raise ValueError('Invalid TOTP secret.')
    return _fernet().encrypt(secret.encode('ascii')).decode('ascii')


def decrypt_secret(ciphertext):
    try:
        secret = _fernet().decrypt(ciphertext.encode('ascii')).decode('ascii')
    except (InvalidToken, ValueError, TypeError, UnicodeError):
        raise ValueError('Stored TOTP secret cannot be decrypted.') from None
    if not _BASE32.fullmatch(secret):
        raise ValueError('Stored TOTP secret is invalid.')
    return secret


def provision_uri(secret, username):
    label = quote(f'{ISSUER}:{username}', safe='')
    query = urlencode({'secret': secret, 'issuer': ISSUER, 'algorithm': 'SHA1',
                       'digits': DIGITS, 'period': PERIOD})
    return f'otpauth://totp/{label}?{query}'


def current_code(secret):
    """Generate the code for the current period (used by enrollment helpers/tests)."""
    return _counter(secret, int(timezone.now().timestamp()) // PERIOD)


def _counter(secret, step):
    key = base64.b32decode(secret + '=' * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack('>Q', step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0f
    value = struct.unpack('>I', digest[offset:offset + 4])[0] & 0x7fffffff
    return f'{value % 10 ** DIGITS:0{DIGITS}d}'


def normalize_totp_code(value):
    if not isinstance(value, str):
        return ''
    cleaned = value.strip().replace(' ', '').replace('-', '')
    return cleaned if _TOTP.fullmatch(cleaned) else ''


def verify_totp(secret, value, *, last_step=None):
    """Return the accepted time step, or None. Reject a reused time step."""
    code = normalize_totp_code(value)
    if not code or not _BASE32.fullmatch(secret):
        return None
    current = int(timezone.now().timestamp()) // PERIOD
    for step in (current, current - 1):
        if last_step is not None and step <= last_step:
            continue
        if hmac.compare_digest(code, _counter(secret, step)):
            return step
    return None


def generate_recovery_codes(count=RECOVERY_COUNT):
    return ['-'.join(secrets.token_hex(6).upper()[index:index + 4] for index in (0, 4, 8))
            for _ in range(count)]


def normalize_recovery_code(value):
    if not isinstance(value, str):
        return ''
    cleaned = value.strip().upper().replace('-', '').replace(' ', '')
    return cleaned if _RECOVERY.fullmatch(cleaned) else ''


def hash_recovery_code(code):
    normalized = normalize_recovery_code(code)
    if not normalized:
        raise ValueError('Invalid recovery code.')
    return make_password(normalized)


def consume_recovery_code(two_factor, value):
    """Mark a matching unused code as consumed. Call inside a row lock."""
    normalized = normalize_recovery_code(value)
    if not normalized:
        return False
    for code in two_factor.recovery_codes.filter(used_at__isnull=True).order_by('pk'):
        if check_password(normalized, code.code_hash):
            code.used_at = timezone.now()
            code.save(update_fields=['used_at'])
            return True
    return False
