"""Phase R11 part 2: which profile the public site shows.

The primary profile (``SiteProfile.is_primary``), but only while it is published: a primary profile that is a draft
shows nothing rather than some other profile. Before any profile is marked primary (a new install before its first
migration), the oldest published profile, which is what the endpoints used before.
"""
from django.db.models import Q
from django.utils import timezone

from .models import SiteProfile


def public_site_profile():
    # One query: the primary profile sorts first (whatever its status); without one, the oldest published profile.
    now = timezone.now()
    row = (SiteProfile.objects.filter(Q(is_primary=True) | Q(status='published', publish_at__lte=now))
           .order_by('-is_primary', 'pk').first())
    if row and row.is_primary and not (row.status == 'published' and row.publish_at is not None and row.publish_at <= now):
        return None
    return row


def primary_profile():
    """The profile the Studio edits: the primary one, else the oldest. None when there are no profiles."""
    return SiteProfile.objects.filter(is_primary=True).first() or SiteProfile.objects.order_by('pk').first()
