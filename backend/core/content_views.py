from django.db.models.functions import Lower
import os

from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404, HttpResponseRedirect
from django.urls import reverse
from urllib.parse import urlsplit
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from django.db import IntegrityError, transaction
from django.db.models import Count, Prefetch
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .content_services import RevisionConflict, SlugConflict, create_profile, create_related, publish_profile_and_settings, update_profile, update_related
from .delete_services import delete_permanently, permanent_requested
from .errors import Conflict
from .media_views import MediaSerializer
from .media_services import public_url
from .models import enquiry_types
from .models import (Article, ContentAudit, Credential, Education, Experience, IdentitySection, MediaAsset, MediaUsage,
                     ProfileSlug, Project, SiteProfile, SiteSettings, Skill, SkillGroup, SocialLink)
from .serializers import ProfilePreviewSerializer, ProfileUpdateSerializer, PublicProfileSerializer, PublicSiteIdentitySerializer
from .career_serializers import PublicCareerSerializer
from .portfolio_serializers import PublicPortfolioSerializer


class ProfileList(generics.ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicProfileSerializer

    def get_queryset(self):
        queryset = SiteProfile.public.all().order_by('id').prefetch_related(
            Prefetch('site_settings', queryset=SiteSettings.objects.all(), to_attr='public_settings'),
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
            Prefetch('site_settings', queryset=SiteSettings.objects.all(), to_attr='public_settings'),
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
    """Public navigation keys (phase 5b). A key appears only when its content is published.

    'about' needs introduction content (bio or identity sections). 'contact' is always present.
    The résumé PDF is not a navigation key: it is linked from /experience when the career payload says so.
    """
    from .models import GalleryEntry, Initiative, MediaAppearance, Programme, Service, SpeakingEvent, TeachingResource
    # About needs introduction content (bio or identity sections); a bare profile shows Contact only.
    navigation = ['about'] if profile.bio.strip() or IdentitySection.public.filter(profile=profile).exists() else []
    career_present = (Experience.public.filter(profile=profile).exists() or Education.public.filter(profile=profile).exists()
                      or SkillGroup.public.filter(profile=profile, skills__in=Skill.public.filter(profile=profile)).exists()
                      or Credential.public.filter(profile=profile).exists())
    initiatives_present = (Initiative.public.filter(profile=profile).exists() or Programme.public.filter(profile=profile).exists()
                           or TeachingResource.public.filter(profile=profile).exists()
                           or SpeakingEvent.public.filter(profile=profile).exists()
                           or MediaAppearance.public.filter(profile=profile).exists())
    if Project.public.filter(profile=profile).exists():
        navigation.append('work')
    if Service.public.filter(profile=profile).exists():
        navigation.append('services')
    if Article.public.filter(profile=profile).exists():
        navigation.append('insights')
    if GalleryEntry.public.filter(profile=profile).exists():
        navigation.append('gallery')
    if career_present:
        navigation.append('experience')
    if initiatives_present:
        navigation.append('initiatives')
    navigation.append('contact')
    # Phase R6: simple pages the owner has switched on.
    from .models import SitePage
    navigation.extend(SitePage.objects.filter(profile=profile, enabled=True).order_by('kind').values_list('kind', flat=True))
    # Phase R10 part 3: the Speaking and Library pages, when switched on.
    flags = features_for(profile)
    navigation.extend(key for key, feature in (('speaking', 'speaking_page'), ('library', 'library')) if flags[feature])
    return navigation


from .features import features_for  # noqa: E402  (no circular import: features imports models lazily)


def public_copy_for(profile):
    from . import site_text
    from .models import SiteText
    stored = SiteText.objects.filter(profile=profile).values_list('values', flat=True).first()
    return site_text.public_overrides(stored)


class PublicSiteIdentityView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicSiteIdentitySerializer)
    def get(self, request, slug):
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        settings = generics.get_object_or_404(SiteSettings, profile=profile)  # configuration, not a publication gate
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
        from .chrome_views import public_chrome_for  # local: chrome_views imports this module
        chrome = public_chrome_for(profile, settings, navigation)
        contact_email = settings.contact_email if settings.show_contact_email and settings.contact_email else ''
        whatsapp = settings.whatsapp_number if settings.show_whatsapp and settings.whatsapp_number else ''
        location = settings.location if settings.show_location and settings.location else ''
        response = Response(PublicSiteIdentitySerializer({
            'slug': profile.slug, 'display_name': profile.display_name, 'headline': profile.headline,
            'show_social_links': settings.show_social_links, 'show_resume': settings.show_resume, 'media': media,
            'navigation': navigation, 'social_links': social_links,
            'contact': {'email': contact_email, 'whatsapp': whatsapp, 'location': location},
            # The contact form's Enquiry type list (the owner adds types from the Studio).
            'enquiry_types': enquiry_types(),
            # Phase R4: the resolved menu, header button, availability and footer settings.
            'chrome': chrome,
            # Phase R6: the owner's wording overrides (an absent key means the default wording).
            'copy': public_copy_for(profile),
            # Phase R10: which optional sections are switched on.
            'features': features_for(profile),
        }).data)
        response['Cache-Control'] = 'no-store'
        return response


SOCIAL_FLAGS = ('show_in_footer', 'show_on_contact', 'show_in_hero', 'show_in_header', 'is_primary')


def resolve_social_url(attrs, current=None):
    """Phase R2: build the URL from a handle when no URL is given, and check the URL belongs to the platform."""
    from .social_platforms import PLATFORMS, url_error, url_from_handle
    platform = attrs.get('platform', current.platform if current else 'website')
    if platform not in PLATFORMS:
        raise ValidationError({'platform': ['Choose a listed platform.']})
    url = (attrs.get('url') or '').strip()
    handle = (attrs.get('handle') or '').strip().lstrip('@')
    if 'handle' in attrs:
        attrs['handle'] = handle
    if not url and handle:
        url, error = url_from_handle(platform, handle)
        if error:
            raise ValidationError({'handle': [error]})
        attrs['url'] = url
    if not url and not (current and 'url' not in attrs):
        raise ValidationError({'url': ['Enter the profile address or a handle.']})
    checked = url or (current.url if current else '')
    message = url_error(platform, checked)
    if message:
        raise ValidationError({'url': [message]})
    return attrs


class SocialLinkAdminSerializer(serializers.ModelSerializer):
    url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    label = serializers.CharField(max_length=80, required=False, allow_blank=True, default='')

    class Meta:
        model = SocialLink
        fields = ('id', 'profile', 'slug', 'platform', 'handle', 'label', 'url', 'position', 'status', 'publish_at',
                  'revision', *SOCIAL_FLAGS)
        read_only_fields = ('id', 'revision')

    def validate(self, attrs):
        return resolve_social_url(attrs)


class SocialLinkWriteSerializer(serializers.Serializer):
    """PATCH. Fields added in R2 are optional: when absent they keep their stored value."""
    expected_revision = serializers.IntegerField(min_value=1)
    slug = serializers.SlugField(max_length=120)
    label = serializers.CharField(max_length=80, allow_blank=True)
    url = serializers.CharField(max_length=500, allow_blank=True)
    position = serializers.IntegerField(min_value=0, required=False, default=0)
    status = serializers.ChoiceField(choices=SocialLink.Status.choices)
    publish_at = serializers.DateTimeField(allow_null=True)
    platform = serializers.ChoiceField(choices=SocialLink._meta.get_field('platform').choices, required=False)
    handle = serializers.CharField(max_length=120, allow_blank=True, required=False)
    show_in_footer = serializers.BooleanField(required=False)
    show_on_contact = serializers.BooleanField(required=False)
    show_in_hero = serializers.BooleanField(required=False)
    show_in_header = serializers.BooleanField(required=False)
    is_primary = serializers.BooleanField(required=False)


@extend_schema(exclude=True)
class SocialLinkAdminList(ProtectedView):
    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10:
            raise ValidationError('A valid profile is required.')
        items = SocialLink.objects.filter(profile_id=profile_id).order_by('position', 'id')[:500]
        from .social_platforms import catalogue
        response = Response({'results': SocialLinkAdminSerializer(items, many=True).data, 'platforms': catalogue()})
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def post(self, request):
        serializer = SocialLinkAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        values['profile'] = SiteProfile.objects.select_for_update().get(pk=values['profile'].pk)
        try:
            item = create_related(model=SocialLink, profile=values.pop('profile'), actor=request.user, **values)
        except SlugConflict:
            raise ValidationError({'slug': ['This slug is already in use.']}) from None
        except DjangoValidationError as exc:
            from .validation import normalize_validation_error
            raise ValidationError(normalize_validation_error(exc)['fields']) from None
        except IntegrityError:
            raise ValidationError({'slug': ['This slug is already in use.']}) from None
        return Response(SocialLinkAdminSerializer(item).data, status=201, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class SocialLinkAdminDetail(ProtectedView):
    @transaction.atomic
    def patch(self, request, pk):
        serializer = SocialLinkWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        revision = values.pop('expected_revision')
        current = SocialLink.objects.filter(pk=pk).first()
        if current is None:
            raise Http404
        values = resolve_social_url(values, current)
        if not values.get('url'):
            values.pop('url', None)
        try:
            item = update_related(model=SocialLink, content_id=pk, expected_revision=revision, actor=request.user, changes=values)
        except SocialLink.DoesNotExist:
            raise Http404 from None
        except RevisionConflict:
            raise Conflict from None
        except SlugConflict:
            raise ValidationError({'slug': ['This slug is already in use.']}) from None
        except DjangoValidationError as exc:
            from .validation import normalize_validation_error
            raise ValidationError(normalize_validation_error(exc)['fields']) from None
        except IntegrityError:
            raise ValidationError({'slug': ['This slug is already in use.']}) from None
        return Response(SocialLinkAdminSerializer(item).data, headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def delete(self, request, pk):
        from rest_framework import serializers as drf_serializers
        class Rev(drf_serializers.Serializer):
            expected_revision = drf_serializers.IntegerField(min_value=1)
        rev = Rev(data=request.data)
        rev.is_valid(raise_exception=True)
        if permanent_requested(request):
            try:
                item = SocialLink.objects.select_for_update().get(pk=pk)
            except SocialLink.DoesNotExist:
                raise Http404 from None
            delete_permanently(item=item, actor=request.user,
                               expected_revision=rev.validated_data['expected_revision'])
            return Response(status=204, headers={'Cache-Control': 'private, no-store'})
        try:
            item = update_related(model=SocialLink, content_id=pk, expected_revision=rev.validated_data['expected_revision'],
                                  actor=request.user, changes={'status': 'archived'})
        except SocialLink.DoesNotExist:
            raise Http404 from None
        except RevisionConflict:
            raise Conflict from None
        return Response(SocialLinkAdminSerializer(item).data, headers={'Cache-Control': 'private, no-store'})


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
        # Phase R11: the primary profile first. Every Studio screen edits the first result, so this must not depend on
        # which profile was saved last.
        queryset = SiteProfile.objects.order_by('-is_primary', 'pk')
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
        results = list(queryset.values('id', 'slug', 'display_name', 'status', 'revision', 'updated_at', 'is_primary')[(page - 1) * 20:page * 20])
        response = Response({'count': total, 'page': page, 'page_size': 20, 'results': results})
        response['Cache-Control'] = 'private, no-store'
        return response

    def post(self, request):
        if SiteProfile.objects.exists():
            raise Conflict('A profile already exists. This site supports a single profile.')
        serializer = ProfileCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            profile = create_profile(actor=request.user, **serializer.validated_data)
        except SlugConflict:
            raise ValidationError({'slug': ['This slug is already in use.']}) from None
        except DjangoValidationError as exc:
            from .validation import normalize_validation_error
            raise ValidationError(normalize_validation_error(exc)['fields']) from None
        response = Response(ProfilePreviewSerializer(profile).data, status=201)
        response['Cache-Control'] = 'private, no-store'
        return response


class AdminPreviewIdentitySectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = IdentitySection
        fields = ('kind', 'slug', 'title', 'body', 'position', 'date_precision', 'year', 'month', 'day', 'status', 'is_private', 'publish_at')
        read_only_fields = fields


class AdminProfilePreviewSerializer(serializers.Serializer):
    profile = ProfilePreviewSerializer()
    portrait = serializers.DictField(allow_null=True)
    identity_sections = AdminPreviewIdentitySectionSerializer(many=True)
    career = serializers.DictField(allow_null=True)
    portfolio = serializers.DictField(allow_null=True)


def admin_preview_payload(profile):
    from .career_views import public_career
    from .media_services import public_url

    portrait = None
    usages = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait').select_related('asset').order_by('id')
    for usage in usages:
        url = public_url(usage.asset)
        if url:
            portrait = {'url': url, 'alt': usage.asset.alt, 'width': usage.asset.width, 'height': usage.asset.height}
            break

    sections = list(IdentitySection.objects.filter(profile=profile, is_private=False).exclude(status='archived').order_by('kind', 'position', 'id'))
    milestones = [s for s in sections if s.kind == 'milestone']
    other = [s for s in sections if s.kind != 'milestone']
    milestones.sort(key=lambda s: (s.year or 10000, s.month or 0, s.day or 0, s.position, s.id))
    ordered_sections = other + milestones

    settings = SiteSettings.objects.filter(profile=profile).first()
    career = public_career(profile, settings) if settings else None
    if career:
        # Exclude confidential/redacted items, same as public view.
        career['experiences'] = [item for item in career.get('experiences', []) if not item.get('is_redacted')]
        career['navigation'] = [n for n in career.get('navigation', []) if n != 'resume' or settings and settings.show_resume]

    projects = list(Project.objects.filter(profile=profile, is_confidential=False).exclude(status='archived').select_related('profile').prefetch_related('skills').order_by('-featured', 'featured_order', '-start_year', 'id'))
    portfolio = None
    if settings:
        # visible technologies for these projects
        tech_ids = Skill.objects.filter(projects__in=projects).exclude(status='archived').order_by(Lower('name'), 'id').distinct()
        portfolio = PublicPortfolioSerializer({
            'slug': profile.slug,
            'display_name': profile.display_name,
            'headline': profile.headline,
            'navigation': site_navigation(profile, settings),
            'categories': sorted({name for p in projects for name in p.categories.values_list('name', flat=True)}, key=str.lower),
            'technologies': list(tech_ids),
            'active_category': '',
            'active_technology': '',
            'projects': projects,
        }).data
    return {
        'profile': ProfilePreviewSerializer(profile).data,
        'portrait': portrait,
        'identity_sections': AdminPreviewIdentitySectionSerializer(ordered_sections, many=True).data,
        'career': career,
        'portfolio': portfolio,
    }


@extend_schema(exclude=True)
class ProfileAdminView(ProtectedView):
    def get(self, request, pk):
        profile = generics.get_object_or_404(SiteProfile, pk=pk)
        payload = dict(ProfilePreviewSerializer(profile).data)
        usage = MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk,
                                          role='portrait').select_related('asset').order_by('pk').first()
        payload['portrait'] = MediaSerializer(usage.asset).data if usage else None
        if request.query_params.get('view') == 'preview':
            payload = admin_preview_payload(profile)
        response = Response(payload)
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
        except RevisionConflict:
            raise Conflict from None
        except SlugConflict:
            raise ValidationError({'slug': ['This slug is already in use.']}) from None
        except DjangoValidationError as exc:
            from .validation import normalize_validation_error
            raise ValidationError(normalize_validation_error(exc)['fields']) from None
        response = Response(ProfilePreviewSerializer(profile).data)
        response['Cache-Control'] = 'private, no-store'
        return response


def settings_data(item):
    if not item:
        return {'exists': False, 'revision': None, 'status': 'draft',
                'publish_at': None, 'show_social_links': True, 'show_resume': False,
                'contact_email': '', 'show_contact_email': False,
                'whatsapp_number': '', 'show_whatsapp': False,
                'location': '', 'show_location': False}
    return {'exists': True, 'revision': item.revision, 'status': item.status,
            'publish_at': item.publish_at, 'show_social_links': item.show_social_links,
            'show_resume': item.show_resume,
            'contact_email': item.contact_email, 'show_contact_email': item.show_contact_email,
            'whatsapp_number': item.whatsapp_number, 'show_whatsapp': item.show_whatsapp,
            'location': item.location, 'show_location': item.show_location}


class PublishTogetherSerializer(serializers.Serializer):
    expected_profile_revision = serializers.IntegerField(min_value=1)
    expected_settings_revision = serializers.IntegerField(min_value=1, allow_null=True)


@extend_schema(exclude=True)
class ProfilePublishTogetherView(ProtectedView):
    @transaction.atomic
    def post(self, request, pk):
        serializer = PublishTogetherSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            profile, settings = publish_profile_and_settings(
                profile_id=pk,
                expected_profile_revision=serializer.validated_data['expected_profile_revision'],
                expected_settings_revision=serializer.validated_data['expected_settings_revision'],
                actor=request.user,
            )
        except SiteProfile.DoesNotExist:
            raise Http404 from None
        except RevisionConflict:
            raise Conflict from None
        except DjangoValidationError:
            raise ValidationError('Invalid content.') from None
        response = Response({
            'profile': ProfilePreviewSerializer(profile).data,
            'settings': settings_data(settings),
        })
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class ProfileReadinessView(ProtectedView):
    def get(self, request, pk):
        profile = generics.get_object_or_404(
            SiteProfile.objects.prefetch_related('social_links'),
            pk=pk,
        )
        now = timezone.now()
        settings = SiteSettings.objects.filter(profile=profile).first()

        profile_live = (
            profile.status == 'published'
            and profile.publish_at is not None and profile.publish_at <= now
        )

        # Phase R11: the site shows the primary profile, unless SITE_PROFILE_SLUG names another one.
        configured_slug = os.environ.get('SITE_PROFILE_SLUG', '').strip()
        slug_matches = profile.slug == configured_slug if configured_slug else profile.is_primary

        public_identity_count = IdentitySection.public.filter(profile=profile).count()

        portrait_usage = (
            MediaUsage.objects.filter(content_type='core.siteprofile', object_id=profile.pk, role='portrait')
            .select_related('asset').first()
        )
        portrait_asset = portrait_usage.asset if portrait_usage else None
        portrait_ready = bool(
            portrait_asset
            and portrait_asset.visibility == MediaAsset.Visibility.PUBLIC
            and portrait_asset.upload_status == 'ready'
            and portrait_asset.resource_type == 'image'
        )

        social_total = profile.social_links.count()
        social_public = SocialLink.public.filter(profile=profile).count()

        checks = [
            {
                'key': 'profile_published',
                'ok': profile_live,
                'label': 'Profile is published and due',
                'fix': 'Set profile status to published. Leave the publish time empty to publish now, or set a time that is now or in the past.',
            },
            {
                'key': 'site_profile_slug',
                'ok': slug_matches,
                'label': 'This is the profile your site shows',
                'fix': 'Make this profile the primary one in Settings › Site. If SITE_PROFILE_SLUG is set in your hosting settings, it must name this profile (or be removed).',
                'matches_site_profile_slug': slug_matches,
            },
            {
                'key': 'public_identity',
                'ok': public_identity_count > 0,
                'label': 'At least one public identity section exists',
                'fix': 'Create an identity section that is published, due, and not private.',
                'public_identity_count': public_identity_count,
            },
            {
                'key': 'portrait_ready',
                'ok': portrait_ready,
                'label': 'Portrait is set and is a public, ready image',
                'fix': 'Upload or select a portrait image that is public and fully processed (ready).',
            },
            {
                'key': 'public_social_links',
                'ok': social_public > 0,
                'label': 'Public social links are available',
                'fix': 'Add social links and make sure they are published and due, and that site settings allow showing social links.',
                'social_links_total': social_total,
                'social_links_public': social_public,
            },
        ]
        response = Response({
            'profile_id': profile.pk,
            'slug': profile.slug,
            'checks': checks,
        })
        response['Cache-Control'] = 'private, no-store'
        return response
