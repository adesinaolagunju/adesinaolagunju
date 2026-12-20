from django.db.models import F, IntegerField as ModelIntegerField
from django.db.models.functions import Coalesce
from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .site_profile import public_site_profile
from . import home_layout
from .features_views import public_stats, public_testimonials
from .media_services import public_url
from .models import (Article, CareerOrganization, Credential, GalleryEntry, HomeLayout, IdentitySection, Initiative,
                     MediaUsage, Programme, Project, Service, SiteSettings, Skill, SkillGroup)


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


class HomeLayoutEntrySerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=list(home_layout.KINDS))
    title = serializers.CharField(allow_blank=True)
    intro = serializers.CharField(allow_blank=True)
    limit = serializers.IntegerField(required=False)
    source = serializers.CharField(required=False)


class HomeServiceSerializer(serializers.Serializer):
    title = serializers.CharField()
    slug = serializers.SlugField()
    description = serializers.CharField(allow_blank=True)
    available = serializers.BooleanField()


class HomeSkillGroupSerializer(serializers.Serializer):
    name = serializers.CharField()
    skills = serializers.ListField(child=serializers.CharField())


class HomeCredentialSerializer(serializers.Serializer):
    title = serializers.CharField()
    slug = serializers.SlugField()
    issuer = serializers.CharField(allow_blank=True)
    year = serializers.IntegerField(allow_null=True)
    verified = serializers.BooleanField()
    image = HomeMediaSerializer(allow_null=True)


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
    # Phase R5: the blocks to show, in order (Studio ▸ Site ▸ Home page), and the data for the blocks added in R5.
    layout = HomeLayoutEntrySerializer(many=True)
    services = HomeServiceSerializer(many=True)
    skill_groups = HomeSkillGroupSerializer(many=True)
    credentials = HomeCredentialSerializer(many=True)
    gallery = HomeCardSerializer(many=True)
    # Phase R10: shown only when Testimonials is switched on (core/features_views.public_testimonials).
    testimonials = serializers.ListField(child=serializers.DictField())
    # Phase R10 part 2: the stats band.
    stats = serializers.ListField(child=serializers.DictField())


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
        profile = public_site_profile()
        if not profile:
            raise Http404
        saved = HomeLayout.objects.filter(profile=profile).values_list('sections', flat=True).first()
        layout = home_layout.public_layout(saved)
        blocks = {entry['kind']: entry for entry in layout}

        def limit(kind, fallback):
            return blocks[kind].get('limit', fallback) if kind in blocks else fallback

        def source(kind):
            return blocks.get(kind, {}).get('source', 'featured')

        projects_qs = Project.public.filter(profile=profile)
        projects_qs = (projects_qs.filter(featured=True).order_by('featured_order', 'id') if source('featured_work') == 'featured'
                       else projects_qs.order_by('-publish_at', 'id'))
        projects = list(projects_qs[:limit('featured_work', 3)]) if 'featured_work' in blocks else []
        project_covers = MediaUsage.objects.filter(content_type='core.project', object_id__in=[x.pk for x in projects],
                                                   role='cover', asset__visibility='public',
                                                   asset__upload_status='ready').select_related('asset').order_by('pk') if projects else []
        covers = {}
        for usage in project_covers:
            covers.setdefault(usage.object_id, media(usage.asset))
        articles_qs = Article.public.filter(profile=profile).select_related('cover')
        articles_qs = (articles_qs.filter(featured=True).order_by('-publish_at', 'featured_order', 'id') if source('insights') == 'featured'
                       else articles_qs.order_by('-publish_at', 'id'))
        articles = list(articles_qs[:limit('insights', 3)]) if 'insights' in blocks else []
        photos = GalleryEntry.public.filter(profile=profile, featured=True).select_related('asset').order_by('position', 'id')[:4]
        initiatives = Initiative.public.filter(profile=profile).select_related('image').order_by('position', 'id')[:limit('initiatives', 3)]
        programmes = Programme.public.filter(profile=profile).select_related('image').order_by('position', 'id')[:min(2, limit('initiatives', 3))]
        # Phase R9: the same order as the About timeline and the Studio timeline editor (by date, undated last).
        milestones = IdentitySection.public.filter(profile=profile, kind='milestone').annotate(
            sort_year=Coalesce('year', 10000, output_field=ModelIntegerField()),
            sort_month=Coalesce('month', 0, output_field=ModelIntegerField()),
            sort_day=Coalesce('day', 0, output_field=ModelIntegerField()),
        ).order_by('sort_year', 'sort_month', 'sort_day', 'position', 'id')[:limit('journey', 3)]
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
            'layout': layout,
            'services': _services(profile, limit('services', 3)) if 'services' in blocks else [],
            'skill_groups': _skill_groups(profile, limit('skills', 8)) if 'skills' in blocks else [],
            'credentials': _credentials(profile, limit('certifications', 6)) if 'certifications' in blocks else [],
            'gallery': _gallery(profile, limit('gallery', 6), source('gallery')) if 'gallery' in blocks else [],
            'testimonials': public_testimonials(profile, limit('testimonials', 3)) if 'testimonials' in blocks else [],
            'stats': public_stats(profile, limit('stats', 4)) if 'stats' in blocks else [],
        }
        return Response(HomepageSerializer(data).data, headers={'Cache-Control': 'no-store'})


def _services(profile, limit):
    items = Service.public.filter(profile=profile).order_by('position', 'id')[:limit]
    return [{'title': x.name, 'slug': x.slug, 'description': x.contribution, 'available': x.available} for x in items]


def _skill_groups(profile, limit):
    """Skill groups with their public skills (featured first, then A to Z), at most eight names per group."""
    groups = list(SkillGroup.public.filter(profile=profile).order_by('position', 'id'))
    by_group = {}
    for skill in Skill.public.filter(profile=profile, group__in=groups):
        by_group.setdefault(skill.group_id, []).append(skill)
    result = []
    for group in groups:
        skills = sorted(by_group.get(group.pk, []), key=lambda item: (not item.is_featured, item.name.lower()))
        if skills:
            result.append({'name': group.name, 'skills': [item.name for item in skills[:8]]})
        if len(result) >= limit:
            break
    return result


def _credentials(profile, limit):
    """The most recently issued credentials, with their certificate image and issuer."""
    items = list(Credential.public.filter(profile=profile).select_related('organization')
                 .order_by(F('issued_year').desc(nulls_last=True), F('issued_month').desc(nulls_last=True),
                           F('issued_day').desc(nulls_last=True), '-id')[:limit])
    public_orgs = set(CareerOrganization.public.filter(profile=profile).values_list('pk', flat=True))
    images = {}
    for usage in MediaUsage.objects.filter(content_type='core.credential', object_id__in=[x.pk for x in items], role='certificate',
                                           asset__visibility='public', asset__upload_status='ready').select_related('asset').order_by('pk'):
        images.setdefault(usage.object_id, media(usage.asset))
    return [{'title': x.title, 'slug': x.slug,
             'issuer': x.organization.name if x.organization_id in public_orgs else (x.issuer_name or ''),
             'year': x.issued_year, 'verified': x.verification_status == 'verified', 'image': images.get(x.pk)} for x in items]


def _gallery(profile, limit, source):
    qs = GalleryEntry.public.filter(profile=profile).select_related('asset')
    qs = qs.order_by('-featured', 'position', 'id') if source == 'featured' else qs.order_by('-publish_at', '-id')
    result = []
    for entry in qs[:limit * 2]:
        image = media(entry.asset)
        if image:
            result.append({'title': entry.title, 'slug': entry.slug, 'description': entry.caption, 'image': image})
        if len(result) >= limit:
            break
    return result
