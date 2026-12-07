from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .media_services import public_url
from .models import (Article, GalleryEntry, IdentitySection, Initiative, MediaUsage, Programme, Project, Service,
                     SiteProfile, SiteSettings)


class HomeMediaSerializer(serializers.Serializer):
    url = serializers.URLField()
    alt = serializers.CharField(allow_blank=True)
    width = serializers.IntegerField()
    height = serializers.IntegerField()
    focal_x = serializers.FloatField()
    focal_y = serializers.FloatField()


class HomeCardSerializer(serializers.Serializer):
    title = serializers.CharField()
    slug = serializers.SlugField()
    description = serializers.CharField(allow_blank=True)
    image = HomeMediaSerializer(allow_null=True)


class HomeProjectCardSerializer(HomeCardSerializer):
    work_type = serializers.CharField()


class HomeInitiativeCardSerializer(HomeCardSerializer):
    stage = serializers.CharField()


class HomePillarSerializer(serializers.Serializer):
    title = serializers.CharField()
    body = serializers.CharField(allow_blank=True)


class HomeArticleCardSerializer(HomeCardSerializer):
    published_at = serializers.DateTimeField(allow_null=True)
    reading_time = serializers.IntegerField()


class HomeTextSerializer(serializers.Serializer):
    title = serializers.CharField()
    body = serializers.CharField(allow_blank=True)
    year = serializers.IntegerField(allow_null=True, required=False)


class HomepageSerializer(serializers.Serializer):
    name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    bio = serializers.CharField(allow_blank=True)
    portrait = HomeMediaSerializer(allow_null=True)
    projects = HomeProjectCardSerializer(many=True)
    articles = HomeArticleCardSerializer(many=True)
    photos = HomeCardSerializer(many=True)
    initiatives = HomeInitiativeCardSerializer(many=True)
    programmes = HomeCardSerializer(many=True)
    milestones = HomeTextSerializer(many=True)
    philosophy = HomeTextSerializer(allow_null=True)
    enquiry_url = serializers.URLField(allow_blank=True)
    brand_statement = serializers.ListField(child=serializers.CharField())
    highlights = serializers.ListField(child=serializers.CharField())
    closing_invitation = serializers.CharField(allow_blank=True)
    pillars = HomePillarSerializer(many=True)
    story_excerpt = serializers.CharField(allow_blank=True)


def media(asset):
    if not asset:
        return None
    url = public_url(asset)
    if not url:
        return None
    return {'url': url, 'alt': asset.alt, 'width': asset.width, 'height': asset.height,
            'focal_x': asset.focal_x, 'focal_y': asset.focal_y}


def _story_excerpt(profile):
    """The body of the first published story chapter, cut at a sentence end near 400 characters (empty when none)."""
    chapter = IdentitySection.public.filter(profile=profile, kind='chapter').exclude(body='').order_by('position', 'id').first()
    if not chapter:
        return ''
    text = ' '.join(chapter.body.split())
    if len(text) <= 400:
        return text
    cut = text[:401].rfind('. ')
    return text[:cut + 1] if cut > 120 else text[:397].rstrip() + '…'


class PublicHomepageView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_homepage', responses=HomepageSerializer, tags=['homepage'])
    def get(self, request):
        profile = SiteProfile.public.first()
        if not profile:
            raise Http404
        projects = list(Project.public.filter(profile=profile, featured=True).order_by('featured_order', 'id')[:3])
        project_covers = MediaUsage.objects.filter(content_type='core.project', object_id__in=[x.pk for x in projects],
                                                   role='cover', asset__visibility='public',
                                                   asset__upload_status='ready').select_related('asset').order_by('pk')
        covers = {}
        for usage in project_covers:
            covers.setdefault(usage.object_id, media(usage.asset))
        articles = Article.public.filter(profile=profile, featured=True).select_related('cover').order_by(
            '-publish_at', 'featured_order', 'id')[:3]
        photos = GalleryEntry.public.filter(profile=profile, featured=True).select_related('asset').order_by('position', 'id')[:4]
        initiatives = Initiative.public.filter(profile=profile).select_related('image').order_by('position', 'id')[:3]
        programmes = Programme.public.filter(profile=profile).select_related('image').order_by('position', 'id')[:2]
        milestones = IdentitySection.public.filter(profile=profile, kind='milestone').order_by('position', 'id')[:3]
        philosophy = IdentitySection.public.filter(profile=profile, kind='philosophy').exclude(body='').order_by('position', 'id').first()
        portrait = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait',
                                            asset__visibility='public', asset__upload_status='ready').select_related('asset').order_by('id').first()
        enquiry = Service.public.filter(profile=profile, available=True).exclude(enquiry_url='').order_by('position', 'id').values_list('enquiry_url', flat=True).first() or ''
        data = {
            'name': profile.display_name, 'headline': profile.headline, 'bio': profile.bio,
            'portrait': media(portrait.asset) if portrait else None,
            'projects': [{'title': x.title, 'slug': x.slug, 'description': x.summary, 'image': covers.get(x.pk), 'work_type': x.work_type} for x in projects],
            'articles': [{'title': x.title, 'slug': x.slug, 'description': x.excerpt, 'image': media(x.cover),
                          'published_at': x.publish_at, 'reading_time': x.reading_time} for x in articles],
            'photos': [{'title': x.title, 'slug': x.slug, 'description': x.caption, 'image': media(x.asset)} for x in photos if media(x.asset)],
            'initiatives': [{'title': x.title, 'slug': x.slug, 'description': x.description, 'image': media(x.image), 'stage': x.stage} for x in initiatives],
            'programmes': [{'title': x.title, 'slug': x.slug, 'description': x.description, 'image': media(x.image)} for x in programmes],
            'milestones': [{'title': x.title, 'body': x.body, 'year': x.year} for x in milestones],
            'philosophy': {'title': philosophy.title, 'body': philosophy.body} if philosophy else None,
            'enquiry_url': enquiry,
            'brand_statement': [line.strip() for line in profile.brand_statement.splitlines() if line.strip()][:3],
            'highlights': [line.strip() for line in profile.highlights.splitlines() if line.strip()][:5],
            'closing_invitation': profile.closing_invitation,
            'story_excerpt': _story_excerpt(profile),
            'pillars': [{'title': x.title, 'body': x.body} for x in
                        IdentitySection.public.filter(profile=profile, kind='pillar').order_by('position', 'id')[:3]],
        }
        return Response(HomepageSerializer(data).data, headers={'Cache-Control': 'no-store'})
