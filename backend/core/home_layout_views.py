"""Studio ▸ Site ▸ Home page (phase R5)."""
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import home_layout as rules
from .features import features_for
from .auth_views import ProtectedView
from .content_views import Conflict
from .models import (Article, ContentAudit, Credential, GalleryEntry, HomeLayout, IdentitySection, Initiative,
                     Programme, Project, Service, SiteProfile, Skill, Stat, Testimonial)


def content_flags(profile):
    """Whether each block has something to show (a block with nothing published is skipped on the site)."""
    pillars = IdentitySection.public.filter(profile=profile, kind='pillar').exists()
    story = IdentitySection.public.filter(profile=profile, kind__in=['chapter', 'milestone']).exists()
    return {
        'highlights': bool(profile.highlights.strip()),
        'pillars': pillars,
        'featured_work': Project.public.filter(profile=profile).exists(),
        'journey': story,
        'insights': Article.public.filter(profile=profile).exists(),
        'initiatives': Initiative.public.filter(profile=profile).exists() or Programme.public.filter(profile=profile).exists(),
        'services': Service.public.filter(profile=profile).exists(),
        'skills': Skill.public.filter(profile=profile, group__status='published').exists(),
        'certifications': Credential.public.filter(profile=profile).exists(),
        'gallery': GalleryEntry.public.filter(profile=profile).exists(),
        'testimonials': features_for(profile)['testimonials'] and Testimonial.public.filter(profile=profile, permission_confirmed=True).exists(),
        'stats': Stat.public.filter(profile=profile).exists(),
        'closing': True,
    }


def studio_payload(profile, layout):
    flags = content_flags(profile)
    return {
        'profile': profile.pk,
        'revision': layout.revision if layout else 0,
        'sections': rules.complete(layout.sections if layout else []),
        'kinds': [{'kind': kind, 'name': spec['name'], 'default_title': spec['title'],
                   'limit': list(spec['limit']) if spec['limit'] else None, 'sources': list(spec['sources']),
                   'has_content': flags[kind]} for kind, spec in rules.KINDS.items()],
        'presets': [{'key': key, 'name': preset['name'], 'description': preset['description'],
                     'sections': rules.preset_sections(key)} for key, preset in rules.PRESETS.items()],
        'closing_invitation': profile.closing_invitation,
        'counts': {'featured_projects': Project.public.filter(profile=profile, featured=True).count(),
                   'featured_articles': Article.public.filter(profile=profile, featured=True).count(),
                   'featured_photos': GalleryEntry.public.filter(profile=profile, featured=True).count()},
    }


@extend_schema(exclude=True)
class HomeLayoutAdminView(ProtectedView):
    audit_action = 'home-layout.saved'

    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10:
            raise ValidationError('A valid profile is required.')
        profile = generics.get_object_or_404(SiteProfile, pk=profile_id)
        layout = HomeLayout.objects.filter(profile=profile).first()
        return Response(studio_payload(profile, layout), headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        profile_id, expected = data.get('profile'), data.get('expected_revision')
        if not isinstance(profile_id, int) or not isinstance(expected, int) or isinstance(expected, bool) or expected < 0:
            raise ValidationError({'profile': ['A valid profile and expected_revision are required.']})
        profile = generics.get_object_or_404(SiteProfile.objects.select_for_update(), pk=profile_id)
        sections = data.get('sections')
        problems = rules.errors(sections)
        if problems:
            raise ValidationError({'sections': problems})
        layout = HomeLayout.objects.select_for_update().filter(profile=profile).first()
        if (layout.revision if layout else 0) != expected:
            raise Conflict
        if layout is None:
            layout = HomeLayout(profile=profile, revision=0)
        layout.sections = rules.clean(sections)
        layout.revision += 1
        layout.updated_by = request.user
        layout.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='updated', revision=layout.revision,
                                    entity_type='homelayout', entity_id=layout.pk)
        self.audit_object_type, self.audit_object_id = 'homelayout', str(layout.pk)
        return Response(studio_payload(profile, layout), headers={'Cache-Control': 'private, no-store'})
