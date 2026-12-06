"""Phase 6a: "Needs attention" for the Studio dashboard.

Every item says what is wrong, why it matters and where to fix it. Queries are bounded: one count and one
bounded fetch per reason, plus one fetch per content model where media is checked. No private data appears
in titles or reasons (contact messages are described without the sender's name or subject).
"""
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response

from .auth_views import ProtectedView
from .models import (Album, Article, ContactMessage, Credential, GalleryEntry, Initiative, MediaUsage, Project, Service,
                     SiteProfile)

LIMIT = 50
REASONS = ['site_offline', 'private_media_in_use', 'contact_delivery_failed', 'scheduled', 'missing_cover', 'missing_project_meta', 'missing_album_cover',
           'missing_excerpt', 'missing_meta_description', 'hidden_credential_link']
REASON_TEXT = {
    'site_offline': 'Your site is offline, so nothing is public.',
    'scheduled': 'Goes live on {when}.',
    'private_media_in_use': 'Uses a private image, so the image will not show.',
    'missing_excerpt': 'Add an excerpt. It appears in search results and link previews.',
    'missing_meta_description': 'Add a meta description. It shapes the search result text.',
    'missing_cover': 'Add a cover image. It is used for social and search previews.',
    'missing_project_meta': 'Add a search description for this case study. It shapes the search result text.',
    'missing_album_cover': 'Add a cover image for this album. It is shown on the gallery and in link previews.',
    'hidden_credential_link': 'Verification link is hidden until the credential is verified.',
    'contact_delivery_failed': 'A contact message could not be sent to your inbox. Retry it from the inbox.',
}
MODEL_KIND = {'core.article': 'article', 'core.project': 'project', 'core.galleryentry': 'gallery',
              'core.initiative': 'initiative', 'core.service': 'service'}
FIX_URL = {'site': '/admin/dashboard', 'album': '/admin/gallery', 'article': '/admin/insights/{id}', 'project': '/admin/work/{id}',
           'gallery': '/admin/gallery', 'initiative': '/admin/initiatives', 'service': '/admin/services',
           'credential': '/admin/experience', 'contact': '/admin/inbox'}
MODELS = {'article': Article, 'project': Project, 'gallery': GalleryEntry, 'initiative': Initiative, 'service': Service}


def _item(kind, pk, title, reason, text):
    url = FIX_URL[kind].format(id=pk) if pk is not None else FIX_URL[kind]
    return {'kind': kind, 'id': pk, 'title': title, 'reason_code': reason, 'reason_text': text, 'fix_url': url}


def _title(obj):
    return getattr(obj, 'title', '') or getattr(obj, 'name', '') or ''


def collect(now=None):
    now = now or timezone.now()
    items, counts = [], {}
    profile = SiteProfile.objects.first()

    # 1. The site is offline (the profile is the only live switch).
    offline = bool(profile) and not SiteProfile.public.filter(pk=profile.pk).exists()
    counts['site_offline'] = 1 if offline else 0
    if offline:
        items.append(_item('site', profile.pk, profile.display_name, 'site_offline', REASON_TEXT['site_offline']))

    # 2. Scheduled items (published, with a future publish time).
    scheduled_total = 0
    for kind, model in MODELS.items():
        qs = model.objects.filter(status='published', publish_at__gt=now).order_by('publish_at', 'pk')
        scheduled_total += qs.count()
        for obj in qs[:LIMIT]:
            when = timezone.localtime(obj.publish_at).strftime('%d %B %Y, %H:%M')
            items.append(_item(kind, obj.pk, _title(obj), 'scheduled', REASON_TEXT['scheduled'].format(when=when)))
    counts['scheduled'] = scheduled_total

    # 3. Published items that use a private image.
    private_usages = list(MediaUsage.objects.filter(asset__visibility='private').values_list('content_type', 'object_id')[:500])
    by_model = {}
    for content_type, object_id in private_usages:
        by_model.setdefault(content_type, set()).add(object_id)
    private_total = 0
    for content_type, ids in by_model.items():
        kind = MODEL_KIND.get(content_type)
        if not kind:
            continue
        published = MODELS[kind].objects.filter(pk__in=ids, status='published')
        private_total += published.count()
        for obj in published[:LIMIT]:
            items.append(_item(kind, obj.pk, _title(obj), 'private_media_in_use', REASON_TEXT['private_media_in_use']))
    counts['private_media_in_use'] = private_total

    # 4. Published articles missing search and social details.
    articles = Article.objects.filter(status='published')
    no_excerpt = articles.filter(excerpt='')
    counts['missing_excerpt'] = no_excerpt.count()
    for obj in no_excerpt.order_by('pk')[:LIMIT]:
        items.append(_item('article', obj.pk, obj.title, 'missing_excerpt', REASON_TEXT['missing_excerpt']))
    no_meta = articles.filter(meta_description='')
    counts['missing_meta_description'] = no_meta.count()
    for obj in no_meta.order_by('pk')[:LIMIT]:
        items.append(_item('article', obj.pk, obj.title, 'missing_meta_description', REASON_TEXT['missing_meta_description']))

    # 5. Published articles and case studies without a cover image.
    covered_projects = MediaUsage.objects.filter(content_type='core.project', role='cover').values('object_id')
    no_cover_articles = articles.filter(cover__isnull=True)
    no_cover_projects = Project.objects.filter(status='published').exclude(pk__in=covered_projects)
    counts['missing_cover'] = no_cover_articles.count() + no_cover_projects.count()
    # 6b: a published case study without a search description, and a published album without a cover.
    no_meta_projects = Project.objects.filter(status='published', meta_description='')
    counts['missing_project_meta'] = no_meta_projects.count()
    for obj in no_meta_projects.order_by('pk')[:LIMIT]:
        items.append(_item('project', obj.pk, obj.title, 'missing_project_meta', REASON_TEXT['missing_project_meta']))
    no_cover_albums = Album.objects.filter(status='published', cover__isnull=True)
    counts['missing_album_cover'] = no_cover_albums.count()
    for obj in no_cover_albums.order_by('pk')[:LIMIT]:
        items.append(_item('album', obj.pk, obj.name, 'missing_album_cover', REASON_TEXT['missing_album_cover']))
    for obj in no_cover_articles.order_by('pk')[:LIMIT]:
        items.append(_item('article', obj.pk, obj.title, 'missing_cover', REASON_TEXT['missing_cover']))
    for obj in no_cover_projects.order_by('pk')[:LIMIT]:
        items.append(_item('project', obj.pk, obj.title, 'missing_cover', REASON_TEXT['missing_cover']))

    # 6. Published credentials with a link that is hidden because the credential is not verified.
    hidden = Credential.objects.filter(status='published').exclude(verified_url='').exclude(verification_status='verified')
    counts['hidden_credential_link'] = hidden.count()
    for obj in hidden.order_by('pk')[:LIMIT]:
        items.append(_item('credential', obj.pk, obj.title, 'hidden_credential_link', REASON_TEXT['hidden_credential_link']))

    # 7. Contact notifications that failed. The sender's name and subject are not shown.
    failed = ContactMessage.objects.filter(delivery_state='failed')
    counts['contact_delivery_failed'] = failed.count()
    for obj in failed.order_by('-created_at', '-pk')[:LIMIT]:
        items.append(_item('contact', obj.pk, 'Message from a visitor', 'contact_delivery_failed',
                           REASON_TEXT['contact_delivery_failed']))

    order = {reason: index for index, reason in enumerate(REASONS)}
    items.sort(key=lambda item: (order[item['reason_code']], item['id'] or 0))
    return items, counts


class AttentionItemSerializer(serializers.Serializer):
    kind = serializers.CharField()
    id = serializers.IntegerField(allow_null=True)
    title = serializers.CharField()
    reason_code = serializers.CharField()
    reason_text = serializers.CharField()
    fix_url = serializers.CharField()


class AttentionResponseSerializer(serializers.Serializer):
    items = AttentionItemSerializer(many=True)
    counts = serializers.DictField(child=serializers.IntegerField())


@extend_schema(exclude=True)  # admin surface: kept out of the public OpenAPI schema
class AttentionView(ProtectedView):
    def get(self, request):
        items, counts = collect()
        return Response({'items': items, 'counts': counts}, headers={'Cache-Control': 'private, no-store'})
