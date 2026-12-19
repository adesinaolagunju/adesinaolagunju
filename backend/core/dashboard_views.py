"""Phase R8: the Studio dashboard summary (Dashboard v2).

One bounded request for the home screen: the site status, how complete the profile is (a weighted checklist where
every missing item links to where it is fixed), how much content there is per type, and this week's numbers.
Counts only; no message text, names or addresses leave this view.
"""
from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from .auth_views import ProtectedView
from .models import (AnalyticsDaily, Article, ContactMessage, Credential, Experience, GalleryEntry, IdentitySection, Initiative,
                     MediaUsage, Project, Service, SiteProfile, Skill, SocialLink, Testimonial)

# (key, label, Studio URL, model). Order is the order on the dashboard.
CONTENT = [
    ('projects', 'Case studies', '/admin/work', Project),
    ('articles', 'Articles', '/admin/insights', Article),
    ('experiences', 'Roles', '/admin/experience', Experience),
    ('skills', 'Skills', '/admin/experience?tab=skills', Skill),
    ('credentials', 'Certificates', '/admin/experience?tab=credentials', Credential),
    ('services', 'Services', '/admin/services', Service),
    ('testimonials', 'Testimonials', '/admin/testimonials', Testimonial),
    ('initiatives', 'Initiatives', '/admin/initiatives', Initiative),
    ('gallery', 'Photos', '/admin/gallery', GalleryEntry),
]


def _counts(model, profile):
    """Total and published rows for one content type (one aggregate query)."""
    queryset = model.objects.filter(profile=profile) if hasattr(model, 'profile') else model.objects.all()
    result = queryset.aggregate(total=Count('pk'), published=Count('pk', filter=Q(status='published')))
    return result['total'] or 0, result['published'] or 0


def strength_checks(profile, published):
    """The profile strength checklist. Weights add up to 100. `published` maps content keys to published counts."""
    settings = getattr(profile, 'site_settings', None)
    has_portrait = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait').exists()
    chapters = IdentitySection.objects.filter(profile=profile, kind=IdentitySection.Kind.CHAPTER, status='published').count()
    social = SocialLink.objects.filter(profile=profile, status='published').count()
    checks = [
        ('headline', 'Add a headline', 10, bool(profile.headline.strip()), '/admin/profile#basics'),
        ('bio', 'Write a short biography', 10, len(profile.bio.strip()) >= 80, '/admin/profile#basics'),
        ('portrait', 'Add a portrait photo', 15, has_portrait, '/admin/profile'),
        ('story', 'Publish a story chapter', 10, chapters >= 1, '/admin/profile#story'),
        ('experience', 'Publish a role in Experience', 10, published['experiences'] >= 1, '/admin/experience'),
        ('skills', 'Publish at least 5 skills', 5, published['skills'] >= 5, '/admin/experience?tab=skills'),
        ('projects', 'Publish 3 case studies', 15, published['projects'] >= 3, '/admin/work'),
        ('article', 'Publish an article', 10, published['articles'] >= 1, '/admin/insights'),
        ('testimonial', 'Publish a testimonial', 5, published['testimonials'] >= 1, '/admin/testimonials'),
        ('social', 'Link 2 social profiles', 5, social >= 2, '/admin/profile'),
        ('contact', 'Add a contact email', 5, bool(settings and settings.contact_email), '/admin/profile'),
    ]
    items = [{'key': key, 'label': label, 'weight': weight, 'done': done, 'fix_url': url} for key, label, weight, done, url in checks]
    score = sum(item['weight'] for item in items if item['done'])
    return {'score': score, 'checks': items}


def week_numbers(today=None):
    """Page views this week and the week before, and contact messages received in the last 7 days."""
    today = today or timezone.localdate()
    start = today - timedelta(days=6)
    previous_start = start - timedelta(days=7)
    views = AnalyticsDaily.objects.filter(event_type='page_view')
    this_week = views.filter(day__gte=start, day__lte=today).aggregate(total=Sum('views'))['total'] or 0
    last_week = views.filter(day__gte=previous_start, day__lt=start).aggregate(total=Sum('views'))['total'] or 0
    since = timezone.now() - timedelta(days=7)
    messages = ContactMessage.objects.filter(created_at__gte=since).count()
    unread = ContactMessage.objects.filter(status='unread').count()
    return {'views': this_week, 'views_previous': last_week, 'messages': messages, 'unread': unread}


@extend_schema(exclude=True)
class StudioDashboardView(ProtectedView):
    def get(self, request):
        profile = SiteProfile.objects.select_related('site_settings').order_by('pk').first()
        payload = {'profile': None, 'content': [], 'strength': None, 'week': week_numbers()}
        if profile:
            live = SiteProfile.public.filter(pk=profile.pk).exists()
            payload['profile'] = {'id': profile.pk, 'display_name': profile.display_name, 'status': profile.status,
                                  'revision': profile.revision, 'live': live}
            published = {}
            for key, label, url, model in CONTENT:
                total, count = _counts(model, profile)
                published[key] = count
                payload['content'].append({'key': key, 'label': label, 'href': url, 'total': total, 'published': count})
            payload['strength'] = strength_checks(profile, published)
        response = Response(payload)
        response['Cache-Control'] = 'private, no-store'
        return response
