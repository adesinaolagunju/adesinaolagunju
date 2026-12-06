from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.paginator import EmptyPage, Paginator
from django.db import transaction
from django.db.models import Prefetch, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .article_serializers import (AdminArticleSerializer, AdminCategorySerializer, AdminPreviewArticleSerializer,
                                  AdminTagSerializer, PreviewArticleInputSerializer, PublicArticleDetailSerializer,
                                  PublicTaxonomySerializer, PublicWritingSerializer, PublicArticlePageSerializer,
                                  PublicReadingArticleSerializer)
from .article_services import (RevisionConflict, SlugConflict, archive_article, archive_taxonomy, article_revisions,
                               autosave_article, preview_draft, publish_article, restore_revision, save_article,
                               save_draft, save_taxonomy, validate_profile, visible_categories, visible_tags)
from .auth_views import ProtectedView
from .content_views import Conflict, site_navigation
from .delete_services import delete_permanently, permanent_requested
from .models import Article, Category, Reference, SiteProfile, SiteSettings, Tag


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def visible_writing_profile():
    profile = SiteProfile.public.first()
    settings = SiteSettings.objects.filter(profile=profile).first() if profile else None
    if not profile or not settings:
        raise Http404
    return profile, settings


def visible_articles(profile):
    return Article.public.filter(profile=profile)


def public_article_queryset(profile):
    """Articles with public-only taxonomy and references fetched in fixed query counts."""
    return visible_articles(profile).select_related('author', 'cover').prefetch_related(
        Prefetch('category', queryset=Category.public.all(), to_attr='public_category'),
        Prefetch('tags', queryset=Tag.public.order_by('position', 'id'), to_attr='public_tags'),
        Prefetch('references', queryset=Reference.public.order_by('position', 'id'), to_attr='public_references'),
    )


def clean_param(request, key, limit=120):
    return (request.query_params.get(key) or '').strip()[:limit]


def related_filter(field, value):
    """Match an admin taxonomy filter by numeric id or exact slug safely."""
    if value.isdigit() and len(value) <= 10:
        return Q(**{f'{field}__pk': int(value)}) | Q(**{f'{field}__slug': value})
    return Q(**{f'{field}__slug': value})


def no_store(data):
    response = Response(data)
    response['Cache-Control'] = 'no-store'
    return response


class PublicWritingTaxonomyView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_writing_taxonomy', responses=PublicTaxonomySerializer, tags=['writing'])
    def get(self, request):
        profile, settings = visible_writing_profile()
        articles = visible_articles(profile)
        payload = {
            'slug': profile.slug,
            'display_name': profile.display_name,
            'navigation': site_navigation(profile, settings),
            'categories': visible_categories(articles),
            'tags': visible_tags(articles),
            'article_count': articles.count(),
        }
        return no_store(PublicTaxonomySerializer(payload).data)


class PublicWritingView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_writing_list', responses=PublicWritingSerializer, tags=['writing'])
    def get(self, request):
        profile, settings = visible_writing_profile()
        articles = visible_articles(profile)
        category = clean_param(request, 'category')
        tag = clean_param(request, 'tag')
        search = clean_param(request, 'search', 150)
        filtered = public_article_queryset(profile)
        if category:
            filtered = filtered.filter(category__slug=category)
        if tag:
            filtered = filtered.filter(tags__slug=tag)
        if search:
            filtered = filtered.filter(Q(title__icontains=search) | Q(subtitle__icontains=search) |
                                       Q(excerpt__icontains=search) | Q(slug__icontains=search))
        filtered = filtered.order_by('-featured', 'featured_order', '-publish_at', 'id')
        payload = {
            'slug': profile.slug,
            'display_name': profile.display_name,
            'headline': profile.headline,
            'navigation': site_navigation(profile, settings),
            'categories': visible_categories(articles),
            'tags': visible_tags(articles),
            'article_count': articles.count(),
            'active_category': category,
            'active_tag': tag,
            'search': search,
            'articles': filtered,
        }
        return no_store(PublicWritingSerializer(payload).data)


class PublicArticleView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_writing_article', responses=PublicArticleDetailSerializer, tags=['writing'])
    def get(self, request, slug):
        profile, _settings = visible_writing_profile()
        article = get_object_or_404(public_article_queryset(profile), slug=slug)
        return no_store(PublicArticleDetailSerializer(article).data)


class PublicReadingListView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_articles_list', responses=PublicArticlePageSerializer, tags=['articles'])
    def get(self, request, kind=None, slug=None):
        profile, _settings = visible_writing_profile()
        articles = visible_articles(profile)
        categories = visible_categories(articles)
        tags = visible_tags(articles)
        category = slug if kind == 'category' else clean_param(request, 'category')
        tag = slug if kind == 'tag' else clean_param(request, 'tag')
        if kind == 'category':
            get_object_or_404(categories, slug=slug)
        if kind == 'tag':
            get_object_or_404(tags, slug=slug)
        filtered = public_article_queryset(profile)
        if category:
            filtered = filtered.filter(category__slug=category)
        if tag:
            filtered = filtered.filter(tags__slug=tag)
        search = clean_param(request, 'search', 150)
        if search:
            filtered = filtered.filter(Q(title__icontains=search) | Q(subtitle__icontains=search) |
                                       Q(excerpt__icontains=search))
        paginator = Paginator(filtered.order_by('-featured', 'featured_order', '-publish_at', 'id'), 9)
        try:
            current = paginator.page(page_number(request))
        except EmptyPage:
            raise Http404 from None
        return no_store(PublicArticlePageSerializer({
            'count': paginator.count, 'page': current.number, 'pages': paginator.num_pages,
            'results': current.object_list, 'categories': categories, 'tags': tags,
        }).data)


class PublicReadingCategoryView(PublicReadingListView):
    @extend_schema(operation_id='public_articles_category', responses=PublicArticlePageSerializer, tags=['articles'])
    def get(self, request, slug):
        return super().get(request, kind='category', slug=slug)


class PublicReadingTagView(PublicReadingListView):
    @extend_schema(operation_id='public_articles_tag', responses=PublicArticlePageSerializer, tags=['articles'])
    def get(self, request, slug):
        return super().get(request, kind='tag', slug=slug)


class PublicReadingDetailView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(operation_id='public_articles_detail', responses=PublicReadingArticleSerializer, tags=['articles'])
    def get(self, request, slug):
        profile, _settings = visible_writing_profile()
        article = get_object_or_404(public_article_queryset(profile), slug=slug)
        article.related = public_article_queryset(profile).filter(category_id=article.category_id).exclude(
            pk=article.pk).order_by('-publish_at', 'id')[:3]
        return no_store(PublicReadingArticleSerializer(article).data)


# ---------------------------------------------------------------------------
# Studio API
# ---------------------------------------------------------------------------

def revision_number(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def private_response(data, status=200, *, noindex=False):
    response = Response(data, status=status)
    response['Cache-Control'] = 'private, no-store'
    if noindex:
        response['X-Robots-Tag'] = 'noindex, nofollow'
        response['Referrer-Policy'] = 'no-referrer'
    return response


def save_or_reject(**kwargs):
    try:
        return kwargs.pop('service')(**kwargs)
    except DjangoValidationError as exc:
        raise ValidationError(exc.messages[0] if exc.messages else 'Invalid article content.') from None
    except (RevisionConflict, SlugConflict):
        raise Conflict from None


def page_number(request):
    try:
        value = int(request.query_params.get('page', '1'))
        if value < 1 or value > 100000:
            raise ValueError
    except ValueError:
        raise ValidationError('Invalid page.') from None
    return value


def page_size(request):
    try:
        value = int(request.query_params.get('page_size', '20'))
        if value < 1 or value > 50:
            raise ValueError
    except ValueError:
        raise ValidationError('Invalid page size.') from None
    return value


@extend_schema(exclude=True)
class WritingArticleList(ProtectedView):
    SORT_FIELDS = {
        'updated': '-updated_at',
        'title': 'title',
        'published': '-publish_at',
        'featured': '-featured',
    }

    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        queryset = Article.objects.select_related('category', 'author', 'cover').prefetch_related('tags').all()
        if profile_id:
            queryset = queryset.filter(profile=validate_profile(profile_id))
        status = (request.query_params.get('status') or '').strip()
        if status:
            if status not in ('draft', 'published', 'archived'):
                raise ValidationError('Invalid status.')
            queryset = queryset.filter(status=status)
        category = clean_param(request, 'category')
        if category:
            queryset = queryset.filter(related_filter('category', category))
        tag = clean_param(request, 'tag')
        if tag:
            queryset = queryset.filter(related_filter('tags', tag)).distinct()
        search = clean_param(request, 'search', 150)
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(subtitle__icontains=search) |
                                       Q(excerpt__icontains=search) | Q(slug__icontains=search))
        sort = (request.query_params.get('sort') or 'updated').strip()
        if sort not in self.SORT_FIELDS:
            raise ValidationError('Invalid sort.')
        queryset = queryset.order_by(self.SORT_FIELDS[sort], '-pk')
        paginator = Paginator(queryset, page_size(request))
        current = paginator.get_page(page_number(request))
        payload = {
            'count': paginator.count,
            'page': current.number,
            'page_size': paginator.per_page,
            'pages': paginator.num_pages,
            'results': AdminArticleSerializer(current.object_list, many=True).data,
        }
        return private_response(payload)

    def post(self, request):
        serializer = AdminArticleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        profile = values.get('profile')
        if not profile:
            raise ValidationError('A profile is required.')
        item = save_or_reject(service=save_article, profile=profile, actor=request.user, values=values)
        return private_response(AdminArticleSerializer(item).data, status=201)


@extend_schema(exclude=True)
class WritingArticleDetail(ProtectedView):
    def get(self, request, pk):
        item = get_object_or_404(Article.objects.select_related('category', 'author'), pk=pk)
        return private_response(AdminArticleSerializer(item).data)

    def patch(self, request, pk):
        item = get_object_or_404(Article, pk=pk)
        serializer = AdminArticleSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_or_reject(service=save_article, profile=item.profile, actor=request.user,
                                 values=serializer.validated_data, item=item,
                                 expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(AdminArticleSerializer(updated).data)

    @transaction.atomic
    def delete(self, request, pk):
        item = get_object_or_404(Article.objects.select_for_update(), pk=pk)
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=revision_number(request.data.get('expected_revision')))
            return private_response(None, status=204)
        save_or_reject(service=archive_article, article=item, actor=request.user,
                       expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(None, status=204)


@extend_schema(exclude=True)
class WritingArticlePreview(ProtectedView):
    def get(self, request, pk):
        item = get_object_or_404(Article.objects.select_related('category', 'author', 'cover'), pk=pk)
        return private_response(AdminPreviewArticleSerializer(item).data, noindex=True)

    def post(self, request, pk):
        get_object_or_404(Article, pk=pk)
        serializer = PreviewArticleInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = save_or_reject(service=preview_draft, actor=request.user, values=serializer.validated_data)
        return private_response(payload, noindex=True)


@extend_schema(exclude=True)
class WritingArticleDraftView(ProtectedView):
    def post(self, request, pk):
        item = get_object_or_404(Article, pk=pk)
        serializer = AdminArticleSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_or_reject(service=save_draft, profile=item.profile, actor=request.user,
                                 values=serializer.validated_data, item=item,
                                 expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(AdminArticleSerializer(updated).data)


@extend_schema(exclude=True)
class WritingArticlePublishView(ProtectedView):
    def post(self, request, pk):
        item = get_object_or_404(Article, pk=pk)
        serializer = AdminArticleSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_or_reject(service=publish_article, profile=item.profile, actor=request.user,
                                 values=serializer.validated_data, item=item,
                                 expected_revision=revision_number(request.data.get('expected_revision')),
                                 publish_at=serializer.validated_data.get('publish_at'))
        return private_response(AdminArticleSerializer(updated).data)


@extend_schema(exclude=True)
class WritingArticleAutosaveView(ProtectedView):
    def post(self, request, pk):
        item = get_object_or_404(Article, pk=pk)
        serializer = AdminArticleSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_or_reject(service=autosave_article, profile=item.profile, actor=request.user,
                                 values=serializer.validated_data, item=item,
                                 expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(AdminArticleSerializer(updated).data)


@extend_schema(exclude=True)
class WritingArticleRevisionListView(ProtectedView):
    def get(self, request, pk):
        item = get_object_or_404(Article, pk=pk)
        return private_response({'results': article_revisions(item)})


@extend_schema(exclude=True)
class WritingArticleRestoreView(ProtectedView):
    def post(self, request, pk):
        item = get_object_or_404(Article, pk=pk)
        try:
            revision_id = int(request.data.get('revision_id'))
        except (TypeError, ValueError):
            raise ValidationError('Choose a valid revision.') from None
        updated = save_or_reject(service=restore_revision, article=item, actor=request.user,
                                 revision_id=revision_id,
                                 expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(AdminArticleSerializer(updated).data)


def taxonomy_query(request, model):
    queryset = model.objects.all()
    profile_id = request.query_params.get('profile', '')
    if profile_id:
        queryset = queryset.filter(profile=validate_profile(profile_id))
    status = (request.query_params.get('status') or '').strip()
    if status:
        if status not in ('draft', 'published', 'archived'):
            raise ValidationError('Invalid status.')
        queryset = queryset.filter(status=status)
    search = clean_param(request, 'search', 150)
    if search:
        queryset = queryset.filter(Q(name__icontains=search) | Q(slug__icontains=search))
    return queryset.order_by('position', 'id')[:500]


@extend_schema(exclude=True)
class WritingCategoryList(ProtectedView):
    def get(self, request):
        items = taxonomy_query(request, Category)
        return private_response({'results': AdminCategorySerializer(items, many=True).data})

    def post(self, request):
        profile = validate_profile(request.data.get('profile'))
        serializer = AdminCategorySerializer(data={**request.data, 'profile': profile.pk})
        serializer.is_valid(raise_exception=True)
        item = save_or_reject(service=save_taxonomy, model=Category, profile=profile, actor=request.user,
                              values=serializer.validated_data)
        return private_response(AdminCategorySerializer(item).data, status=201)


@extend_schema(exclude=True)
class WritingCategoryDetail(ProtectedView):
    def get(self, request, pk):
        item = get_object_or_404(Category, pk=pk)
        return private_response(AdminCategorySerializer(item).data)

    def patch(self, request, pk):
        item = get_object_or_404(Category, pk=pk)
        serializer = AdminCategorySerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_or_reject(service=save_taxonomy, model=Category, profile=item.profile, actor=request.user,
                                 values=serializer.validated_data, item=item,
                                 expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(AdminCategorySerializer(updated).data)

    @transaction.atomic
    def delete(self, request, pk):
        item = get_object_or_404(Category.objects.select_for_update(), pk=pk)
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=revision_number(request.data.get('expected_revision')))
            return private_response(None, status=204)
        save_or_reject(service=archive_taxonomy, model=Category, item=item, actor=request.user,
                       expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(None, status=204)


@extend_schema(exclude=True)
class WritingTagList(ProtectedView):
    def get(self, request):
        items = taxonomy_query(request, Tag)
        return private_response({'results': AdminTagSerializer(items, many=True).data})

    def post(self, request):
        profile = validate_profile(request.data.get('profile'))
        serializer = AdminTagSerializer(data={**request.data, 'profile': profile.pk})
        serializer.is_valid(raise_exception=True)
        item = save_or_reject(service=save_taxonomy, model=Tag, profile=profile, actor=request.user,
                              values=serializer.validated_data)
        return private_response(AdminTagSerializer(item).data, status=201)


@extend_schema(exclude=True)
class WritingTagDetail(ProtectedView):
    def get(self, request, pk):
        item = get_object_or_404(Tag, pk=pk)
        return private_response(AdminTagSerializer(item).data)

    def patch(self, request, pk):
        item = get_object_or_404(Tag, pk=pk)
        serializer = AdminTagSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = save_or_reject(service=save_taxonomy, model=Tag, profile=item.profile, actor=request.user,
                                 values=serializer.validated_data, item=item,
                                 expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(AdminTagSerializer(updated).data)

    @transaction.atomic
    def delete(self, request, pk):
        item = get_object_or_404(Tag.objects.select_for_update(), pk=pk)
        if permanent_requested(request):
            delete_permanently(item=item, actor=request.user,
                               expected_revision=revision_number(request.data.get('expected_revision')))
            return private_response(None, status=204)
        save_or_reject(service=archive_taxonomy, model=Tag, item=item, actor=request.user,
                       expected_revision=revision_number(request.data.get('expected_revision')))
        return private_response(None, status=204)
