"""Public discovery records generated from current publication state."""
from urllib.parse import urljoin, urlsplit

from django.conf import settings
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .media_services import public_url
from .article_services import public_author_name
from .models import Album, Article, Category, GalleryEntry, Project, SiteProfile, SiteSettings
from .portfolio_serializers import cover_payload
from .seo_views import safe_url


class DiscoveryRecordSerializer(serializers.Serializer):
    id = serializers.CharField()
    kind = serializers.CharField()
    title = serializers.CharField()
    summary = serializers.CharField(allow_blank=True)
    url = serializers.URLField()
    published = serializers.DateTimeField()
    updated = serializers.DateTimeField()
    # The public cover (articles, case studies) or photo (gallery) image, for sitemap image entries; null otherwise.
    image = serializers.URLField(allow_null=True)
    # The article's author, as its page shows it (the profile's display name for the owner); null for other kinds.
    author = serializers.CharField(allow_null=True)


class DiscoveryProfileSerializer(serializers.Serializer):
    name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    bio = serializers.CharField(allow_blank=True)
    url = serializers.URLField()
    # The latest change to the site: its settings, profile or any record (sitemap lastmod for the page list).
    updated = serializers.DateTimeField()


def record_image(kind, row):
    """The image a sitemap lists for a record: the public, ready cover or photo only (never a private asset)."""
    if kind == 'article':
        return public_url(row.cover) if row.cover_id else None
    if kind == 'project':
        cover = cover_payload(row)
        return cover['url'] if cover else None
    if kind == 'gallery':
        return public_url(row.asset) if row.asset_id else None
    return None


class PublicDiscoveryView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(exclude=True)
    def get(self, request, slug):
        profile = get_object_or_404(SiteProfile.public, slug=slug)
        settings_row = get_object_or_404(SiteSettings, profile=profile)
        base = getattr(settings, 'PUBLIC_SITE_URL', '')
        try:
            parsed = urlsplit(base)
            if (not safe_url(base) or parsed.query or parsed.fragment or parsed.path not in ('', '/')):
                raise ValueError
        except ValueError:
            return Response({'error': 'Public discovery is not configured.'}, status=503,
                            headers={'Cache-Control': 'no-store'})
        records = []
        visible_entries = GalleryEntry.public.filter(profile=profile)
        for kind, query, prefix in (
            ('article', Article.public.filter(profile=profile, noindex=False).select_related('author', 'profile'), '/insights/'),
            ('project', Project.public.filter(profile=profile), '/work/'),
            ('gallery', visible_entries, '/gallery/'),
            ('topic', Category.public.filter(profile=profile, pk__in=Article.public.filter(profile=profile).values('category_id')),
             '/topics/'),
            ('album', Album.public.filter(profile=profile, entries__in=visible_entries).distinct(), '/gallery/albums/'),
        ):
            for row in query.order_by('-publish_at', '-pk')[:5000]:
                url = urljoin(base, prefix + row.slug)
                if kind == 'article' and row.canonical_url and safe_url(row.canonical_url):
                    url = row.canonical_url
                if kind == 'topic':
                    summary = row.description
                    row.title = row.name
                elif kind == 'album':
                    summary = row.description
                    row.title = row.name
                else:
                    summary = (row.excerpt or row.plain_text) if kind == 'article' else (
                        row.summary if kind == 'project' else (row.caption or row.story))
                records.append({'id': f'{kind}:{row.pk}', 'kind': kind, 'title': row.title,
                                'summary': summary[:4000], 'url': url,
                                'published': row.publish_at, 'updated': row.updated_at,
                                'image': record_image(kind, row),
                                'author': public_author_name(row) if kind == 'article' else None})
        latest = max([profile.updated_at, settings_row.updated_at] + [record['updated'] for record in records])
        result = {'profile': DiscoveryProfileSerializer({'name': profile.display_name,
                  'headline': profile.headline, 'bio': profile.bio, 'url': urljoin(base, '/profile'),
                  'updated': latest}).data,
                  'records': DiscoveryRecordSerializer(records, many=True).data}
        return Response(result, headers={'Cache-Control': 'no-store'})
