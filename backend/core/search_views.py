"""Public, bounded search over existing publication-filtered content."""
from itertools import chain

from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector
from django.db import connection
from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Article, Credential, GalleryEntry, IdentitySection, Initiative, Project, SiteProfile, SiteSettings

PAGE_SIZE = 10
MAX_PAGE = 100
MAX_QUERY = 150

# Each vector has a matching PostgreSQL functional GIN index in migration 0021.
SOURCES = (
    (SiteProfile, 'biography', ('display_name',), ('headline', 'bio'), '/about'),
    (IdentitySection, 'biography', ('title',), ('body',), '/my-story'),
    (Article, 'articles', ('title',), ('subtitle', 'excerpt', 'plain_text'), '/articles/{slug}'),
    (Project, 'projects', ('title',), ('summary', 'problem', 'solution', 'architecture', 'outcomes', 'lessons'), '/portfolio/{slug}'),
    (GalleryEntry, 'gallery', ('title',), ('caption', 'story', 'alt'), '/gallery/{slug}'),
    (Credential, 'credentials', ('title',), ('description', 'issuer_name'), '/certifications'),
    (Initiative, 'initiatives', ('title',), ('description',), '/initiatives'),
)


def vector(title, body):
    return SearchVector(*title, config='english', weight='A') + SearchVector(*body, config='english', weight='B')


class PublicSearchView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(exclude=True)
    def get(self, request):
        q = request.query_params.get('q', '').strip()
        raw_page = request.query_params.get('page', '1')
        if (len(q) > MAX_QUERY or len(raw_page) > 3 or not raw_page.isascii()
                or not raw_page.isdigit() or not 1 <= int(raw_page) <= MAX_PAGE):
            return Response({'error': 'Invalid query or page.'}, status=400, headers={'Cache-Control': 'no-store'})
        page = int(raw_page)
        response = {'query': q, 'page': page, 'page_size': PAGE_SIZE, 'count': 0, 'results': []}
        if not q:
            return Response(response, headers={'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow'})
        profile = SiteProfile.public.first()
        if not profile or not SiteSettings.public.filter(profile=profile).exists():
            return Response(response, headers={'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow'})
        results = []
        for model, group, title, body, href in SOURCES:
            rows = model.public.filter(pk=profile.pk) if model is SiteProfile else model.public.filter(profile=profile)
            if connection.vendor == 'postgresql':
                search_vector = vector(title, body)
                query = SearchQuery(q, config='english', search_type='plain')
                rows = rows.annotate(search_document=search_vector).filter(search_document=query)
                rows = rows.annotate(rank=SearchRank(search_vector, query)).order_by('-rank', 'pk')
            else:
                # Portable development/test fallback; PostgreSQL is the production search engine.
                terms = q.split()
                for term in terms:
                    predicate = Q()
                    for field in chain(title, body):
                        predicate |= Q(**{f'{field}__icontains': term})
                    rows = rows.filter(predicate)
                rows = rows.order_by('pk')
            response['count'] += rows.count()
            for row in rows[:page * PAGE_SIZE]:
                name = getattr(row, title[0])
                text = next((getattr(row, field) for field in body if getattr(row, field)), '')
                url = href.format(slug=row.slug)
                if model is IdentitySection:
                    route = {'chapter': 'my-story', 'milestone': 'journey', 'acknowledgement': 'about',
                             'vision': 'vision', 'mission': 'philosophy', 'philosophy': 'philosophy',
                             'value': 'philosophy'}[row.kind]
                    url = f'/{route}#{row.kind}-{row.slug}'
                results.append({'group': group, 'title': name, 'snippet': ' '.join(text.split())[:240],
                                'url': url, 'rank': float(getattr(row, 'rank', 0)),
                                '_pk': row.pk})
        results.sort(key=lambda item: (-item['rank'], item['group'], item['_pk']))
        response['results'] = [{k: v for k, v in item.items() if k not in ('rank', '_pk')}
                               for item in results[(page - 1) * PAGE_SIZE:page * PAGE_SIZE]]
        return Response(response, headers={'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow'})
