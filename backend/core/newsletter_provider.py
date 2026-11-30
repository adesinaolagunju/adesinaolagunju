"""Provider transport and conservative retry classification shared by newsletter delivery paths.

Resend idempotency keys expire after 24 hours. Retries therefore reuse the same key and are
never scheduled beyond that window; an ambiguous outcome is never retried automatically.
"""
import json
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone as dt_timezone
from email.utils import parsedate_to_datetime

from django.conf import settings


@dataclass(frozen=True)
class ProviderOutcome:
    outcome: str
    provider_id: str = ''
    status: int | None = None
    failure_class: str = ''
    retry_after: datetime | None = None


def send(payload, idempotency_key):
    """Call the external provider with no database transaction held by the caller."""
    request = urllib.request.Request(
        'https://api.resend.com/emails', method='POST', data=json.dumps(payload).encode(),
        headers={'Authorization': f'Bearer {settings.RESEND_API_KEY}', 'Content-Type': 'application/json',
                 'Idempotency-Key': idempotency_key},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            result = json.loads(response.read(4096))
        if not isinstance(result, dict) or not isinstance(result.get('id'), str) or not result['id'] or len(result['id']) > 200:
            return ProviderOutcome('uncertain', failure_class='invalid_provider_response')
        return ProviderOutcome('accepted', provider_id=result['id'])
    except urllib.error.HTTPError as exc:
        status = exc.code
        exc.close()
        if status == 429:
            return ProviderOutcome('retry', status=status, failure_class='rate_limited', retry_after=_retry_after(exc.headers.get('Retry-After')))
        if 400 <= status < 500 and status != 409:
            return ProviderOutcome('failed', status=status, failure_class='provider_rejected')
        # 409 and 5xx may have been accepted by the provider; do not retry automatically.
        return ProviderOutcome('uncertain', status=status, failure_class='ambiguous')
    except Exception:
        return ProviderOutcome('uncertain', failure_class='ambiguous_transport')


def _retry_after(value):
    if not value:
        return None
    try:
        seconds = int(value.strip())
        if 0 <= seconds <= 86400:
            return datetime.now(dt_timezone.utc) + timedelta(seconds=seconds)
    except (TypeError, ValueError):
        pass
    try:
        parsed = parsedate_to_datetime(value)
        if parsed is None:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt_timezone.utc)
        return parsed.astimezone(dt_timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None


def retry_at(attempts, first_attempted_at, outcome=None, now=None):
    """Return the next retry time, or None when no safe retry remains."""
    now = now or datetime.now(dt_timezone.utc)
    if attempts >= max(1, int(getattr(settings, 'NEWSLETTER_MAX_ATTEMPTS', 3))):
        return None
    retention = max(3600, int(getattr(settings, 'NEWSLETTER_IDEMPOTENCY_RETENTION_SECONDS', 86400)))
    deadline = first_attempted_at + timedelta(seconds=retention)
    candidate = outcome.retry_after if outcome and outcome.retry_after else None
    if candidate is None:
        base = max(1, int(getattr(settings, 'NEWSLETTER_RETRY_BASE_SECONDS', 300)))
        ceiling = max(base, int(getattr(settings, 'NEWSLETTER_RETRY_MAX_SECONDS', 3600)))
        candidate = now + timedelta(seconds=min(base * (2 ** max(0, attempts - 1)), ceiling))
    if candidate <= now:
        candidate = now + timedelta(seconds=1)
    return candidate if candidate < deadline else None
