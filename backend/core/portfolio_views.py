from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import ProtectedView
from .career_views import Conflict
from .content_views import SiteSettings, site_navigation
from .delete_services import delete_permanently, permanent_requested
from .models import ContentAudit, Project, SiteProfile, Technology
from .portfolio_serializers import (AdminPreviewProjectSerializer, AdminProjectSerializer,
                                    AdminTechnologySerializer, PublicPortfolioSerializer,
                                    PublicProjectDetailSerializer)
from .portfolio_services import (RevisionConflict, archive_project, save_project, validate_relations,
                                 visible_technologies)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def visible_profile():
    profile = SiteProfile.public.first()
    settings = SiteSettings.public.filter(profile=profile).first() if profile else None
    if not profile or not settings:
        raise Http404
    return profile


def portfolio_projects(profile):
    return Project.public.filter(profile=profile)


def save_or_reject(**kwargs):
    try:
        return save_project(**kwargs)
    except DjangoValidationError as exc:
        raise ValidationError(exc.messages[0] if exc.messages else 'Invalid portfolio content.') from None
    except RevisionConflict:
        raise Conflict from None


class PublicPortfolioView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_portfolio_list', responses=PublicPortfolioSerializer, tags=['portfolio'])
    def get(self, request):
        profile = visible_profile()
        settings = SiteSettings.public.filter(profile=profile).first()
        projects = list(portfolio_projects(profile).order_by('-featured', 'featured_order', '-start_year', 'id'))
        category = (request.query_params.get('category') or '').strip()
        technology = (request.query_params.get('technology') or '').strip()
        if category:
            projects = [item for item in projects if item.category == category]
        if technology:
            projects = [item for item in projects
                        if item.technologies.filter(slug=technology, status='published', approved=True,
                                                    publish_at__lte=timezone.now()).exists()]
        data = {
            'slug': profile.slug,
            'display_name': profile.display_name,
            'headline': profile.headline,
            'navigation': site_navigation(profile, settings),
            'categories': sorted({item.category for item in portfolio_projects(profile)}),
            'technologies': list(visible_technologies(portfolio_projects(profile))),
            'active_category': category,
            'active_technology': technology,
            'projects': projects,
        }
        response = Response(PublicPortfolioSerializer(data).data)
        response['Cache-Control'] = 'no-store'
        return response


class PublicProjectView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_portfolio_project', responses=PublicProjectDetailSerializer, tags=['portfolio'])
    def get(self, request, slug):
        profile = visible_profile()
        queryset = portfolio_projects(profile).filter(slug=slug).prefetch_related('technologies')
        project = get_object_or_404(queryset)
        project._related_projects = list(portfolio_projects(profile).exclude(pk=project.pk).order_by(
            '-featured', 'featured_order', '-start_year', 'id')[:4])
        response = Response(PublicProjectDetailSerializer(project).data)
        response['Cache-Control'] = 'no-store'
        return response


# ---------------------------------------------------------------------------
# Studio API
# ---------------------------------------------------------------------------

@extend_schema(exclude=True)
class PortfolioAdminTechnologyList(ProtectedView):
    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10 or not SiteProfile.objects.filter(pk=profile_id).exists():
            raise ValidationError('A valid profile is required.')
        items = Technology.objects.filter(profile_id=profile_id).order_by('position', 'id')[:500]
        response = Response({'results': AdminTechnologySerializer(items, many=True).data})
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def post(self, request):
        serializer = AdminTechnologySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        profile = values.pop('profile')
        item = Technology(owner=request.user, profile=profile, **values)
        item.full_clean()
        item.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='created', revision=item.revision,
                                    entity_type=item._meta.model_name, entity_id=item.pk)
        response = Response(AdminTechnologySerializer(item).data, status=201)
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class PortfolioAdminTechnologyDetail(ProtectedView):
    def _item(self, pk):
        return get_object_or_404(Technology, pk=pk)

    @transaction.atomic
    def patch(self, request, pk):
        item = self._item(pk)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        serializer = AdminTechnologySerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        if 'profile' in values and values['profile'].pk != item.profile_id:
            raise ValidationError('Profile cannot be changed.')
        values.pop('profile', None)
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
        item.full_clean()
        item.save()
        ContentAudit.objects.create(actor=request.user, profile=item.profile, event='updated', revision=item.revision,
                                    entity_type=item._meta.model_name, entity_id=item.pk)
        response = Response(AdminTechnologySerializer(item).data)
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def delete(self, request, pk):
        item = self._item(pk)
        if permanent_requested(request):
            item = get_object_or_404(Technology.objects.select_for_update(), pk=pk)
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return Response(status=204, headers={'Cache-Control': 'private, no-store'})
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        item.status = 'archived'
        item.revision += 1
        item.save(update_fields=['status', 'revision', 'updated_at'])
        ContentAudit.objects.create(actor=request.user, profile=item.profile, event='archived', revision=item.revision,
                                    entity_type=item._meta.model_name, entity_id=item.pk)
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class PortfolioAdminList(ProtectedView):
    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10 or not SiteProfile.objects.filter(pk=profile_id).exists():
            raise ValidationError('A valid profile is required.')
        items = Project.objects.filter(profile_id=profile_id).select_related('profile').prefetch_related(
            'technologies', 'sections', 'metrics', 'links', 'project_media').order_by('id')[:500]
        response = Response({'results': AdminProjectSerializer(items, many=True).data})
        response['Cache-Control'] = 'private, no-store'
        return response

    def post(self, request):
        serializer = AdminProjectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        profile = values.get('profile')
        if not profile:
            raise ValidationError('A profile is required.')
        validate_relations(profile, values)
        item = save_or_reject(profile=profile, actor=request.user, values=values)
        response = Response(AdminProjectSerializer(item).data, status=201)
        response['Cache-Control'] = 'private, no-store'
        return response


@extend_schema(exclude=True)
class PortfolioAdminDetail(ProtectedView):
    def _item(self, pk):
        return get_object_or_404(Project.objects.select_related('profile').prefetch_related(
            'technologies', 'sections', 'metrics', 'links', 'project_media'), pk=pk)

    def get(self, request, pk):
        response = Response(AdminProjectSerializer(self._item(pk)).data)
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def patch(self, request, pk):
        item = self._item(pk)
        if request.data.get('expected_revision') != item.revision:
            raise Conflict
        serializer = AdminProjectSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        validate_relations(item.profile, values)
        item = save_or_reject(profile=item.profile, actor=request.user, values=values, item=item,
                              expected_revision=request.data.get('expected_revision'))
        response = Response(AdminProjectSerializer(item).data)
        response['Cache-Control'] = 'private, no-store'
        return response

    @transaction.atomic
    def delete(self, request, pk):
        if permanent_requested(request):
            item = get_object_or_404(Project.objects.select_for_update(), pk=pk)
            delete_permanently(item=item, actor=request.user,
                               expected_revision=request.data.get('expected_revision'))
            return Response(status=204, headers={'Cache-Control': 'private, no-store'})
        item = self._item(pk)
        archive_project(project=item, actor=request.user, expected_revision=request.data.get('expected_revision'))
        return Response(status=204, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class PortfolioAdminPreview(ProtectedView):
    def get(self, request, pk):
        item = get_object_or_404(Project.objects.select_related('profile').prefetch_related(
            'technologies', 'sections', 'metrics', 'links', 'project_media'), pk=pk)
        response = Response(AdminPreviewProjectSerializer(item).data)
        response['Cache-Control'] = 'private, no-store'
        return response
