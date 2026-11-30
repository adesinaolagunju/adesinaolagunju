"""Deploy-time checks for settings that are easy to leave unsafe in production.

These checks are intentionally deploy-only: local tests and disposable
integrations can use HTTP and synthetic secrets without changing application
behaviour. Production must satisfy every error before `check --deploy` passes.
"""

from django.conf import settings
from django.core.checks import Error, Tags, Warning as CheckWarning, register


@register(Tags.security, deploy=True)
def production_security_settings(app_configs=None, **kwargs):
    errors = []
    if settings.DEBUG:
        return errors

    def add(level, message, hint, check_id):
        errors.append(level(message, hint=hint, id=check_id))

    if len(settings.SECRET_KEY) < 32:
        add(Error, 'SECRET_KEY is too short.', 'Use an independent random value of at least 32 characters.',
            'core.security.E001')
    if not settings.JWT_SIGNING_KEY or len(settings.JWT_SIGNING_KEY) < 32:
        add(Error, 'JWT_SIGNING_KEY is missing or too short.',
            'Use an independent random value of at least 32 characters.', 'core.security.E002')
    if not settings.INTERNAL_AUTH_SECRET or len(settings.INTERNAL_AUTH_SECRET) < 32:
        add(Error, 'INTERNAL_AUTH_SECRET is missing or too short.',
            'Configure the same independent random value privately in Django and the BFF.',
            'core.security.E003')
    secrets = [value for value in (settings.SECRET_KEY, settings.JWT_SIGNING_KEY, settings.INTERNAL_AUTH_SECRET) if value]
    if len(set(secrets)) != len(secrets):
        add(Error, 'Authentication secrets are reused.',
            'SECRET_KEY, JWT_SIGNING_KEY and INTERNAL_AUTH_SECRET must all differ.',
            'core.security.E004')

    if not settings.ALLOWED_HOSTS or '*' in settings.ALLOWED_HOSTS:
        add(Error, 'ALLOWED_HOSTS must be an explicit list in production.',
            'Set exact public hostnames; wildcards are not accepted.', 'core.security.E005')
    if not settings.CSRF_TRUSTED_ORIGINS:
        add(Error, 'CSRF_TRUSTED_ORIGINS is empty.',
            'List the exact HTTPS origin of the Next.js site.', 'core.security.E006')
    elif any(origin.startswith('http://') for origin in settings.CSRF_TRUSTED_ORIGINS):
        add(Error, 'CSRF_TRUSTED_ORIGINS contains an HTTP origin.',
            'Production origins must use HTTPS.', 'core.security.E007')

    if not settings.SECURE_SSL_REDIRECT:
        add(Error, 'SECURE_SSL_REDIRECT is disabled.', 'Enable HTTPS redirect in production.',
            'core.security.E008')
    if not settings.SESSION_COOKIE_SECURE or not settings.CSRF_COOKIE_SECURE:
        add(Error, 'Session or CSRF cookies are not Secure.', 'Keep both cookie flags enabled in production.',
            'core.security.E009')
    if not settings.SESSION_COOKIE_HTTPONLY or not settings.CSRF_COOKIE_HTTPONLY:
        add(Error, 'Session or CSRF cookies are readable by JavaScript.',
            'Keep both cookies HttpOnly; the BFF returns the CSRF token in JSON.',
            'core.security.E010')
    if settings.SECURE_HSTS_SECONDS < 31536000:
        add(Error, 'SECURE_HSTS_SECONDS is below one year.',
            'Set at least 31536000 after confirming HTTPS for all subdomains.',
            'core.security.E011')
    if not settings.SECURE_HSTS_INCLUDE_SUBDOMAINS:
        add(CheckWarning, 'HSTS does not include subdomains.',
            'Enable this once all production subdomains support HTTPS.',
            'core.security.W012')
    if not settings.TRUST_X_FORWARDED_PROTO:
        add(CheckWarning, 'X-Forwarded-Proto is not trusted.',
            'Set TRUST_X_FORWARDED_PROTO only if a trusted proxy overwrites that header.',
            'core.security.W013')
    if settings.ANALYTICS_ENABLED and not settings.ANALYTICS_INGEST_SECRET:
        add(CheckWarning, 'Analytics ingest has no configured secret.',
            'Set ANALYTICS_INGEST_SECRET privately in both tiers, or disable analytics.',
            'core.security.W014')
    return errors
