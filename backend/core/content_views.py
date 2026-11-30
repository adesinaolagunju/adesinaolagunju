from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404, HttpResponseRedirect
from django.urls import reverse
from urllib.parse import urlsplit
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from django.db.models import Count, Prefetch
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .content_services import RevisionConflict, SlugConflict, create_profile, update_profile
from .media_services import public_url
from .models import (Article, ContentAudit, Credential, Education, Experience, IdentitySection, MediaAsset, MediaUsage,
                     ProfileSlug, Project, SiteProfile, SiteSettings, Skill, SkillGroup, SocialLink)
from .serializers import ProfilePreviewSerializer, ProfileUpdateSerializer, PublicProfileSerializer, PublicSiteIdentitySerializer


class ProfileList(generics.ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicProfileSerializer

    def get_queryset(self):
        queryset = SiteProfile.public.all().order_by('id').prefetch_related(
            Prefetch('site_settings', queryset=SiteSettings.public.all(), to_attr='public_settings'),
            Prefetch('social_links', queryset=SocialLink.public.order_by('position', 'id'),
                     to_attr='public_social_links'),
        )
        search = self.request.query_params.get('search', '').strip()[:150]
        if search:
            from django.db.models import Q
            queryset = queryset.filter(Q(display_name__icontains=search) | Q(headline__icontains=search))
        return queryset


class ProfileDetail(generics.RetrieveAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicProfileSerializer
    lookup_field = 'slug'

    def get_queryset(self):
        return SiteProfile.public.all().prefetch_related(
            Prefetch('site_settings', queryset=SiteSettings.public.all(), to_attr='public_settings'),
            Prefetch('social_links', queryset=SocialLink.public.order_by('position', 'id'),
                     to_attr='public_social_links'),
        )

    def get(self, request, *args, **kwargs):
        slug = kwargs['slug']
        if not self.get_queryset().filter(slug=slug).exists():
            redirect = ProfileSlug.objects.filter(
                slug=slug, ever_published=True, profile__in=self.get_queryset(),
            ).select_related('profile').first()
            if redirect:
                response = HttpResponseRedirect(reverse('public:profile-detail', kwargs={'slug': redirect.profile.slug}))
                response['Cache-Control'] = 'no-store'
                return response
            raise Http404
        return super().get(request, *args, **kwargs)


def site_navigation(profile, settings):
    """Derive public navigation only from content that is actually published."""
    navigation = []
    if profile.bio.strip() or IdentitySection.public.filter(profile=profile).exists():
        navigation.append('about')
    visible = {
        'experience': Experience.public.filter(profile=profile).exists(),
        'education': Education.public.filter(profile=profile).exists(),
        'skills': SkillGroup.public.filter(profile=profile, skills__in=Skill.public.filter(profile=profile)).exists(),
        'certifications': Credential.public.filter(profile=profile).exists(),
        'portfolio': Project.public.filter(profile=profile).exists(),
        'writing': Article.public.filter(profile=profile).exists(),
    }
    navigation.extend(key for key, present in visible.items() if present)
    if settings.show_resume and any(value for key, value in visible.items() if key != 'portfolio'):
        navigation.append('resume')
    from .models import GalleryEntry
    if GalleryEntry.public.filter(profile=profile).exists():
        navigation.append('gallery')
    from .models import Initiative, MediaAppearance, Programme, SpeakingEvent, TeachingResource
    if Initiative.public.filter(profile=profile).exists() or Programme.public.filter(profile=profile).exists():
        navigation.append('initiatives')
    if TeachingResource.public.filter(profile=profile).exists() or Programme.public.filter(profile=profile).exists():
        navigation.append('teaching')
    if SpeakingEvent.public.filter(profile=profile).exists():
        navigation.append('speaking')
    if MediaAppearance.public.filter(profile=profile).exists():
        navigation.append('media')
    from .models import Influence, Service
    if Influence.public.filter(profile=profile).exists():
        navigation.append('influences')
    if Service.public.filter(profile=profile).exists():
        navigation.append('services')
    navigation.append('contact')
    return navigation


class PublicSiteIdentityView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicSiteIdentitySerializer)
    def get(self, request, slug):
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        settings = generics.get_object_or_404(SiteSettings.public, profile=profile)
        usages = MediaUsage.objects.filter(
            content_type='core.siteprofile', object_id=profile.pk, role__in=['logo', 'portrait'],
            asset__visibility='public', asset__upload_status='ready',
        ).select_related('asset').order_by('pk')
        media = []
        for usage in usages:
            asset = usage.asset
            url = public_url(asset)
            if url:
                media.append({'role': usage.role, 'url': url, 'alt': asset.alt,
                              'width': asset.width, 'height': asset.height})
        social_links = []
        for link in SocialLink.public.filter(profile=profile).order_by('position', 'id'):
            try:
                parsed = urlsplit(link.url)
                if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
                    continue
            except ValueError:
                continue
            social_links.append(link)
        navigation = site_navigation(profile, settings)
        response = Response(PublicSiteIdentitySerializer({
            'slug': profile.slug, 'display_name': profile.display_name, 'headline': profile.headline,
            'show_social_links': settings.show_social_links, 'show_resume': settings.show_resume, 'media': media,
            'navigation': navigation, 'social_links': social_links,
        }).data)
        response['Cache-Control'] = 'no-store'
        return response


class Conflict(APIException):
    status_code = 409
    default_detail = 'The content has changed or the slug is unavailable.'
    default_code = 'conflict'


class ProfileCreateSerializer(serializers.Serializer):
    slug = serializers.SlugField(max_length=120)
    display_name = serializers.CharField(max_length=150)
    headline = serializers.CharField(max_length=250, required=False, allow_blank=True)
    bio = serializers.CharField(required=False, allow_blank=True)


@extend_schema(exclude=True)
class StudioOverviewView(ProtectedView):
    def get(self, request):
        counts = {}
        for name, model in (('profiles', SiteProfile), ('settings', SiteSettings), ('social_links', SocialLink)):
            by_status = {item['status']: item['count'] for item in model.objects.values('status').annotate(count=Count('id'))}
            counts[name] = {status: by_status.get(status, 0) for status in ('draft', 'published', 'archived')}
        recent = list(SiteProfile.objects.order_by('-updated_at', '-pk').values(
            'id', 'display_name', 'slug', 'status', 'revision', 'updated_at')[:8])
        activity = list(ContentAudit.objects.select_related('profile').order_by('-created_at', '-pk').values(
            'event', 'entity_type', 'entity_id', 'revision', 'created_at', 'profile__display_name')[:10])
        response = Response({'counts': counts, 'media_count': MediaAsset.objects.count(), 'recent_profiles': recent, 'activity': activity})
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class StudioProfilesView(ProtectedView):
    def get(self, request):
        queryset = SiteProfile.objects.order_by('-updated_at', '-pk')
        status = request.query_params.get('status', '')
        if status:
            if status not in ('draft', 'published', 'archived'):
                raise ValidationError('Invalid status.')
            queryset = queryset.filter(status=status)
        search = request.query_params.get('search', '').strip()[:150]
        if search:
            from django.db.models import Q
            queryset = queryset.filter(Q(display_name__icontains=search) | Q(slug__icontains=search))
        try:
            page = int(request.query_params.get('page', '1'))
            if page < 1 or page > 100000:
                raise ValueError
        except ValueError:
            raise ValidationError('Invalid page.') from None
        total = queryset.count()
        results = list(queryset.values('id', 'slug', 'display_name', 'status', 'revision', 'updated_at')[(page - 1) * 20:page * 20])
        response = Response({'count': total, 'page': page, 'page_size': 20, 'results': results})
        response['Cache-Control'] = 'private, no-store'
        return response

    def post(self, request):
        serializer = ProfileCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            profile = create_profile(actor=request.user, **serializer.validated_data)
        except SlugConflict:
            raise Conflict from None
        except DjangoValidationError:
            raise ValidationError('Invalid content.') from None
        response = Response(ProfilePreviewSerializer(profile).data, status=201)
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class ProfileAdminView(ProtectedView):
    def get(self, request, pk):
        profile = generics.get_object_or_404(SiteProfile, pk=pk)
        response = Response(ProfilePreviewSerializer(profile).data)
        response['Cache-Control'] = 'private, no-store'
        return response

    def patch(self, request, pk):
        serializer = ProfileUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        revision = values.pop('expected_revision')
        try:
            profile = update_profile(profile_id=pk, expected_revision=revision, actor=request.user, changes=values)
        except SiteProfile.DoesNotExist:
            raise Http404 from None
        except (RevisionConflict, SlugConflict):
            raise Conflict from None
        except DjangoValidationError:
            raise ValidationError('Invalid content.') from None
        response = Response(ProfilePreviewSerializer(profile).data)
        response['Cache-Control'] = 'private, no-store'
        return response
