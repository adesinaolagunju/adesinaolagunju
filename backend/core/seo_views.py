"""Structured identity data drawn exclusively from existing public managers."""
from django.db.models.functions import Lower
from urllib.parse import urlsplit

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .career_serializers import safe_public_organization
from .media_services import public_url
from .models import (Article, Credential, Education, Experience, Initiative, MediaUsage, Project,
                     SiteProfile, SiteSettings, Skill, SkillGroup, SocialLink)


def safe_url(value):
    try:
        parsed = urlsplit(value)
        return bool(parsed.scheme in ('http', 'https') and parsed.hostname
                    and not parsed.username and not parsed.password)
    except ValueError:
        return False


class PublicStructuredIdentityView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(exclude=True)
    def get(self, request, slug):
        profile = get_object_or_404(SiteProfile.public, slug=slug)
        settings = get_object_or_404(SiteSettings, profile=profile)
        links = [link.url for link in SocialLink.public.filter(profile=profile).order_by('position', 'pk')
                 if safe_url(link.url)]
        education = [{'name': name} for item in Education.public.filter(profile=profile).select_related('organization')
                     if (name := safe_public_organization(item))]
        qualifications = [{'name': item.degree, 'field': item.field_of_study}
                          for item in Education.public.filter(profile=profile)]
        # Only verified credentials are structured data (their verification URL is then the only link to them).
        credentials = [{'name': item.title, 'issuer': safe_public_organization(item), 'slug': item.slug,
                        'url': item.verified_url if safe_url(item.verified_url) else None}
                       for item in Credential.public.filter(profile=profile, verification_status='verified')
                       .select_related('organization')]
        articles = [{'title': item.title,
                     'path': item.canonical_url if safe_url(item.canonical_url) else f'/insights/{item.slug}'}
                    for item in Article.public.filter(profile=profile, noindex=False)]
        projects = [{'title': item.title, 'path': f'/work/{item.slug}'}
                    for item in Project.public.filter(profile=profile)]
        positions = [{'role': item.role, 'organization': safe_public_organization(item), 'current': item.is_current}
                     for item in Experience.public.filter(profile=profile, is_confidential=False).select_related('organization')]
        initiatives = [{'title': item.title, 'path': '/initiatives'}
                       for item in Initiative.public.filter(profile=profile)]
        skills = list(Skill.public.filter(profile=profile, group__in=SkillGroup.public.filter(profile=profile))
                      .order_by(Lower('name'), 'id').values_list('name', flat=True))
        portrait = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait',
                                             asset__visibility='public', asset__upload_status='ready',
                                             asset__resource_type='image').select_related('asset').order_by('pk').first()
        image = public_url(portrait.asset) if portrait else None
        contact_email = settings.contact_email if settings.show_contact_email and settings.contact_email else ''
        # The location is published only when the owner shows it.
        location = settings.location if settings.show_location and settings.location else ''
        return Response({'slug': profile.slug, 'name': profile.display_name, 'headline': profile.headline,
                         'description': profile.bio, 'same_as': links, 'education': education,
                         'credentials': credentials, 'qualifications': qualifications, 'experience': positions,
                         'initiatives': initiatives, 'skills': skills, 'portrait': image, 'works': articles + projects,
                         'contact_email': contact_email, 'location': location},
                        headers={'Cache-Control': 'no-store'})
