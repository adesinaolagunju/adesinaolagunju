"""Newsletter configuration validation and standards-compatible unsubscribe headers.

Validation returns stable reason codes only. Secret values, addresses and tokens are never
included in messages, logs or API responses. No legal owner or privacy details are invented:
the feature stays disabled until the operator supplies every required value.
"""
from urllib.parse import urlsplit

from django.conf import settings


def https_url(value):
    """Return a parsed HTTPS URL, or None when it is missing or unsafe."""
    try:
        parsed = urlsplit(value or '')
    except (TypeError, ValueError):
        return None
    if (parsed.scheme != 'https' or not parsed.netloc or parsed.username or parsed.password
            or parsed.query or parsed.fragment):
        return None
    return parsed


def config_errors():
    """Stable validation codes for newsletter configuration (no values or secrets)."""
    errors = []
    if not getattr(settings, 'NEWSLETTER_ENABLED', False):
        errors.append('disabled')
    if not getattr(settings, 'RESEND_API_KEY', ''):
        errors.append('provider_key_missing')
    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', '') or ''
    if '@' not in from_email or from_email.startswith('@') or from_email.endswith('@'):
        errors.append('from_email_invalid')
    if not https_url(getattr(settings, 'NEWSLETTER_SITE_URL', '')):
        errors.append('site_url_invalid')
    if not https_url(getattr(settings, 'NEWSLETTER_PRIVACY_URL', '')):
        errors.append('privacy_url_invalid')
    if not str(getattr(settings, 'NEWSLETTER_PRIVACY_POLICY_VERSION', '') or '').strip():
        errors.append('privacy_version_missing')
    if not str(getattr(settings, 'NEWSLETTER_SENDER_NAME', '') or '').strip():
        errors.append('sender_name_missing')
    if not str(getattr(settings, 'NEWSLETTER_MAILING_ADDRESS', '') or '').strip():
        errors.append('mailing_address_missing')
    return errors


def configured():
    """True only when all public/newsletter configuration requirements are satisfied."""
    return not config_errors()


def campaigns_configured():
    """Campaign sending additionally requires its own feature flag."""
    return bool(configured() and getattr(settings, 'NEWSLETTER_CAMPAIGNS_ENABLED', False))


def unsubscribe_url(token):
    """Absolute RFC 8058 one-click endpoint URL for a token-safe path segment."""
    return settings.NEWSLETTER_SITE_URL.rstrip('/') + '/api/v1/public/newsletter/one-click/' + token


def unsubscribe_headers(token):
    """Resend custom headers for standards-compatible one-click unsubscribe."""
    return {
        'List-Unsubscribe': f'<{unsubscribe_url(token)}>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    }
