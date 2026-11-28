from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404, HttpResponseRedirect
from django.urls import reverse
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .content_services import RevisionConflict, SlugConflict, update_profile
from .media_services import public_url
from .models import MediaUsage, ProfileSlug, SiteProfile, SiteSettings
from .serializers import ProfilePreviewSerializer, ProfileUpdateSerializer, PublicProfileSerializer, PublicSiteIdentitySerializer


class ProfileList(generics.ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicProfileSerializer

    def get_queryset(self):
        queryset = SiteProfile.public.all().order_by('id')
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
        return SiteProfile.public.all()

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
        response = Response(PublicSiteIdentitySerializer({
            'slug': profile.slug, 'display_name': profile.display_name, 'headline': profile.headline,
            'show_social_links': settings.show_social_links, 'media': media,
        }).data)
        response['Cache-Control'] = 'no-store'
        return response


class Conflict(APIException):
    status_code = 409
    default_detail = 'The content has changed or the slug is unavailable.'
    default_code = 'conflict'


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
