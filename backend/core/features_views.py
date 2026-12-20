"""Phase R10: Studio ▸ Site ▸ Features, and the public testimonials and /links data."""
from django.db import models, transaction
from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .site_profile import public_site_profile
from .auth_views import ProtectedView
from .content_views import Conflict
from .features import FEATURES, features_for
from .media_services import public_url
from .models import (Award, Book, ContentAudit, FaqItem, Language, LinkItem, MediaUsage, ProcessStep, Project, Quote, Service,
                     SiteFeatures, SiteProfile, SpeakingTopic, Stat, Testimonial)


def photo_payload(asset):
    if not asset:
        return None
    url = public_url(asset)
    return {'url': url, 'alt': asset.alt, 'width': asset.width, 'height': asset.height} if url else None


# --- Features -------------------------------------------------------------------------------------------------------

def features_payload(profile, row):
    flags = features_for(profile)
    return {'profile': profile.pk, 'revision': row.revision if row else 0, 'values': flags,
            'features': [{'key': key, 'name': name, 'description': description} for key, (name, description) in FEATURES.items()]}


@extend_schema(exclude=True)
class SiteFeaturesAdminView(ProtectedView):
    audit_action = 'site-features.saved'

    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10:
            raise ValidationError('A valid profile is required.')
        profile = generics.get_object_or_404(SiteProfile, pk=profile_id)
        return Response(features_payload(profile, SiteFeatures.objects.filter(profile=profile).first()),
                        headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        profile_id, expected, values = data.get('profile'), data.get('expected_revision'), data.get('values')
        if not isinstance(profile_id, int) or not isinstance(expected, int) or isinstance(expected, bool) or expected < 0:
            raise ValidationError({'profile': ['A valid profile and expected_revision are required.']})
        if not isinstance(values, dict) or set(values) - set(FEATURES) or not all(isinstance(v, bool) for v in values.values()):
            raise ValidationError({'values': ['Send each feature as true or false.']})
        profile = generics.get_object_or_404(SiteProfile.objects.select_for_update(), pk=profile_id)
        row = SiteFeatures.objects.select_for_update().filter(profile=profile).first()
        if (row.revision if row else 0) != expected:
            raise Conflict
        if row is None:
            row = SiteFeatures(profile=profile, revision=0)
        for key, value in values.items():
            setattr(row, key, value)
        row.revision += 1
        row.updated_by = request.user
        row.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='updated', revision=row.revision,
                                    entity_type='sitefeatures', entity_id=row.pk)
        self.audit_object_type, self.audit_object_id = 'sitefeatures', str(row.pk)
        return Response(features_payload(profile, row), headers={'Cache-Control': 'private, no-store'})


# --- Testimonials -------------------------------------------------------------------------------------------------

class PublicTestimonialSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    quote = serializers.CharField()
    author_name = serializers.CharField()
    author_role = serializers.CharField(allow_blank=True)
    author_company = serializers.CharField(allow_blank=True)
    author_url = serializers.URLField(allow_blank=True)
    photo = serializers.DictField(allow_null=True)
    relationship = serializers.CharField()
    project = serializers.SlugField(allow_null=True)
    service = serializers.SlugField(allow_null=True)
    year = serializers.IntegerField(allow_null=True)
    featured = serializers.BooleanField()


class PublicTestimonialListSerializer(serializers.Serializer):
    results = PublicTestimonialSerializer(many=True)


def public_testimonials(profile, limit=100):
    """Published, permission-confirmed testimonials (featured first). Links to drafts or private work are dropped."""
    if not features_for(profile)['testimonials']:
        return []
    items = list(Testimonial.public.filter(profile=profile, permission_confirmed=True).select_related('photo')
                 .order_by('-featured', 'position', 'id')[:limit])
    public_projects = set(Project.public.filter(profile=profile).values_list('pk', flat=True))
    public_services = set(Service.public.filter(profile=profile).values_list('pk', flat=True))
    projects = dict(Project.objects.filter(pk__in=public_projects).values_list('pk', 'slug'))
    services = dict(Service.objects.filter(pk__in=public_services).values_list('pk', 'slug'))
    return [{'slug': item.slug, 'quote': item.quote, 'author_name': item.author_name, 'author_role': item.author_role,
             'author_company': item.author_company, 'author_url': item.author_url, 'photo': photo_payload(item.photo),
             'relationship': item.relationship, 'project': projects.get(item.project_id), 'service': services.get(item.service_id),
             'year': item.year, 'featured': item.featured} for item in items]


class PublicTestimonialView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_testimonials_list', responses=PublicTestimonialListSerializer, tags=['testimonials'])
    def get(self, request):
        profile = public_site_profile()
        results = public_testimonials(profile) if profile else []
        return Response({'results': results}, headers={'Cache-Control': 'no-store'})


# --- Links page ----------------------------------------------------------------------------------------------------

class PublicLinkButtonSerializer(serializers.Serializer):
    title = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    url = serializers.CharField()
    highlight = serializers.BooleanField()


class PublicLinksPageSerializer(serializers.Serializer):
    name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    portrait = serializers.DictField(allow_null=True)
    links = PublicLinkButtonSerializer(many=True)


class PublicLinksView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicLinksPageSerializer)
    def get(self, request, slug):
        from .chrome import link_error
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        if not features_for(profile)['links_page']:
            raise Http404
        portrait = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait',
                                            asset__visibility='public', asset__upload_status='ready').select_related('asset').order_by('id').first()
        links = [{'title': item.title, 'description': item.description, 'url': item.url, 'highlight': item.highlight}
                 for item in LinkItem.public.filter(profile=profile).order_by('position', 'id')[:50] if not link_error(item.url)]
        data = {'name': profile.display_name, 'headline': profile.headline,
                'portrait': photo_payload(portrait.asset) if portrait else None, 'links': links}
        return Response(PublicLinksPageSerializer(data).data, headers={'Cache-Control': 'no-store'})


# --- Phase R10 part 2: How I work, FAQ, awards, languages, stats --------------------------------------------------

def public_stats(profile, limit=8):
    """Published stats for the home stats band (the block itself is the switch)."""
    return [{'value': item.value, 'suffix': item.suffix, 'label': item.label}
            for item in Stat.public.filter(profile=profile).order_by('position', 'id')[:limit]]


def public_extras(profile):
    flags = features_for(profile)
    ordered = lambda model: model.public.filter(profile=profile).order_by('position', 'id')[:100]  # noqa: E731
    return {
        # An empty list means "use the default steps" on the Services page.
        'process_steps': [{'title': item.title, 'description': item.description} for item in ordered(ProcessStep)],
        'faqs': [{'question': item.question, 'answer': item.answer, 'scope': item.scope} for item in ordered(FaqItem)] if flags['faq'] else [],
        'awards': [{'title': item.title, 'issuer': item.issuer, 'year': item.year, 'description': item.description, 'url': item.url}
                   for item in ordered(Award)] if flags['awards'] else [],
        'languages': [{'name': item.name, 'proficiency': item.proficiency, 'proficiency_label': item.get_proficiency_display()}
                      for item in ordered(Language)] if flags['languages'] else [],
    }


class PublicExtrasSerializer(serializers.Serializer):
    process_steps = serializers.ListField(child=serializers.DictField())
    faqs = serializers.ListField(child=serializers.DictField())
    awards = serializers.ListField(child=serializers.DictField())
    languages = serializers.ListField(child=serializers.DictField())


class PublicExtrasView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_extras', responses=PublicExtrasSerializer, tags=['extras'])
    def get(self, request):
        profile = public_site_profile()
        data = public_extras(profile) if profile else {'process_steps': [], 'faqs': [], 'awards': [], 'languages': []}
        return Response(data, headers={'Cache-Control': 'no-store'})


# --- Phase R10 part 3: /speaking and /library ---------------------------------------------------------------------

class PublicSpeakingSerializer(serializers.Serializer):
    name = serializers.CharField()
    topics = serializers.ListField(child=serializers.DictField())
    talks = serializers.ListField(child=serializers.DictField())


class PublicSpeakingView(APIView):
    """Topics, then published talks (newest first). 404 until "Speaking page" is switched on."""
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_speaking_page', responses=PublicSpeakingSerializer, tags=['extras'])
    def get(self, request, slug):
        from .models import SpeakingEvent
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        if not features_for(profile)['speaking_page']:
            raise Http404
        topics = [{'title': item.title, 'summary': item.summary, 'audience': item.audience, 'duration': item.duration,
                   'formats': [{'key': key, 'label': SpeakingTopic.FORMATS[key]} for key in item.formats if key in SpeakingTopic.FORMATS]}
                  for item in SpeakingTopic.public.filter(profile=profile).order_by('position', 'id')[:50]]
        events = SpeakingEvent.public.filter(profile=profile).select_related('image').order_by(
            models.F('start_date').desc(nulls_last=True), 'position', 'id')[:100]
        talks = [{'title': item.title, 'slug': item.slug, 'description': item.description, 'date': item.start_date,
                  'location': item.location, 'url': item.public_url, 'image': photo_payload(item.image),
                  'video_id': item.video_id if item.video_rights_approved else ''} for item in events]
        data = {'name': profile.display_name, 'topics': topics, 'talks': talks}
        return Response(PublicSpeakingSerializer(data).data, headers={'Cache-Control': 'no-store'})


class PublicLibrarySerializer(serializers.Serializer):
    books = serializers.ListField(child=serializers.DictField())
    quotes = serializers.ListField(child=serializers.DictField())


class PublicLibraryView(APIView):
    """Books (each with its shelf) and quotes, in the owner's order. 404 until "Library page" is switched on."""
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_library_page', responses=PublicLibrarySerializer, tags=['extras'])
    def get(self, request, slug):
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        if not features_for(profile)['library']:
            raise Http404
        books = [{'title': item.title, 'author': item.author, 'shelf': item.shelf, 'note': item.note, 'url': item.url,
                  'cover': photo_payload(item.cover)}
                 for item in Book.public.filter(profile=profile).select_related('cover').order_by('position', 'id')[:300]]
        quotes = [{'text': item.text, 'author': item.author, 'source': item.source}
                  for item in Quote.public.filter(profile=profile).order_by('position', 'id')[:100]]
        return Response(PublicLibrarySerializer({'books': books, 'quotes': quotes}).data, headers={'Cache-Control': 'no-store'})
