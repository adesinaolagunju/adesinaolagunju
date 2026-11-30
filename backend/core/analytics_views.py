"""Aggregate analytics, privacy controls and sanitized audit views."""
import hmac
import re
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from .analytics import EVENT_TYPES, privacy_snapshot, record_event
from .auth_views import ProtectedView
from .models import AdminAuditEvent, AnalyticsDaily, Article, PrivacySettings, Project

_SLUG_PATH = re.compile(r'^/(?:articles|portfolio)/([a-z0-9]+(?:-[a-z0-9]+)*)$')


class AnalyticsUnavailable(APIException):
    status_code = 503
    default_detail = 'Analytics unavailable.'


class AnalyticsIngestOnly(BasePermission):
    def has_permission(self, request, view):
        expected = settings.ANALYTICS_INGEST_SECRET
        if not expected:
            # Let post() report an explicit unavailable state instead of a credential failure.
            return True
        supplied = request.headers.get('X-Internal-Auth', '')
        return hmac.compare_digest(expected, supplied)


class AnalyticsEventSerializer(serializers.Serializer):
    event = serializers.ChoiceField(choices=EVENT_TYPES)
    path = serializers.CharField(max_length=200, trim_whitespace=False)


@extend_schema(exclude=True)
class AnalyticsIngestView(APIView):
    authentication_classes = []
    permission_classes = [AnalyticsIngestOnly]

    def post(self, request):
        if not settings.ANALYTICS_INGEST_SECRET:
            raise AnalyticsUnavailable()
        if request.content_type != 'application/json':
            raise ValidationError('Invalid request.')
        try:
            length = int(request.META.get('CONTENT_LENGTH') or 0)
        except (TypeError, ValueError):
            raise ValidationError('Invalid request.') from None
        if length > 4096 or not isinstance(request.data, dict) or set(request.data) - {'event', 'path'}:
            raise ValidationError('Invalid request.')
        serializer = AnalyticsEventSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record_event(path=serializer.validated_data['path'], event_type=serializer.validated_data['event'],
                     user_agent=request.META.get('HTTP_USER_AGENT', ''))
        return Response(status=204)


@extend_schema(exclude=True)
class PublicPrivacyView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(privacy_snapshot(), headers={'Cache-Control': 'no-store'})


@extend_schema(exclude=True)
class AnalyticsOverviewView(ProtectedView):
    def get(self, request):
        try:
            days = int(request.query_params.get('days', '30'))
        except (TypeError, ValueError):
            raise ValidationError('Invalid range.') from None
        if days not in (7, 30, 90):
            raise ValidationError('Invalid range.')
        today = timezone.localdate()
        start = today - timedelta(days=days - 1)
        rows = list(AnalyticsDaily.objects.filter(day__gte=start, day__lte=today).values('day', 'path', 'event_type', 'views'))
        by_day = {}
        page_views = 0
        events = 0
        article_counts = {}
        project_counts = {}
        for row in rows:
            events += row['views']
            if row['event_type'] != 'page_view':
                continue
            page_views += row['views']
            by_day[row['day']] = by_day.get(row['day'], 0) + row['views']
            match = _SLUG_PATH.fullmatch(row['path'])
            if match:
                target = article_counts if row['path'].startswith('/articles/') else project_counts
                slug = match.group(1)
                target[slug] = target.get(slug, 0) + row['views']

        def ranked(counts, records):
            titles = {item['slug']: item['title'] for item in records.filter(slug__in=counts).values('slug', 'title')}
            return [{'slug': slug, 'title': titles[slug], 'views': count}
                    for slug, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:5]
                    if slug in titles]

        series = [{'day': (start + timedelta(days=offset)).isoformat(), 'views': by_day.get(start + timedelta(days=offset), 0)}
                  for offset in range(days)]
        data = {
            'available': True,
            'collection_enabled': privacy_snapshot()['collection_active'],
            'has_data': page_views > 0,
            'range_days': days,
            'generated_at': timezone.now().isoformat(),
            'total_views': page_views,
            'total_events': events,
            'series': series,
            'top_articles': ranked(article_counts, Article.public.all()),
            'top_projects': ranked(project_counts, Project.public.all()),
        }
        return Response(data, headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class AdminAuditListView(ProtectedView):
    def get(self, request):
        try:
            days = int(request.query_params.get('days', '30'))
            page = int(request.query_params.get('page', '1'))
        except (TypeError, ValueError):
            raise ValidationError('Invalid request.') from None
        if not 1 <= days <= 3650 or not 1 <= page <= 100000:
            raise ValidationError('Invalid request.')
        queryset = AdminAuditEvent.objects.select_related('actor').filter(
            timestamp__gte=timezone.now() - timedelta(days=days))
        action = request.query_params.get('action', '').strip()[:80]
        actor = request.query_params.get('actor', '').strip()[:150]
        if action:
            queryset = queryset.filter(action=action)
        if actor:
            queryset = queryset.filter(actor__username=actor)
        total = queryset.count()
        results = list(queryset.order_by('-timestamp', '-pk').values(
            'id', 'actor__username', 'action', 'object_type', 'object_id', 'timestamp', 'metadata')[((page - 1) * 20):(page * 20)])
        for item in results:
            item['actor_username'] = item.pop('actor__username')
            item['id'] = str(item['id'])
        return Response({'count': total, 'page': page, 'page_size': 20, 'results': results},
                        headers={'Cache-Control': 'private, no-store'})


class PrivacySettingsSerializer(serializers.Serializer):
    analytics_enabled = serializers.BooleanField()
    analytics_retention_days = serializers.IntegerField(min_value=1, max_value=365)
    audit_retention_days = serializers.IntegerField(min_value=30, max_value=3650)


@extend_schema(exclude=True)
class PrivacyAdminView(ProtectedView):
    audit_action = 'privacy.updated'
    audit_object_type = 'privacysettings'
    audit_object_id = 'singleton'

    def get(self, request):
        item = PrivacySettings.current()
        return Response(privacy_snapshot(), headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        serializer = PrivacySettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = PrivacySettings.current()
        for key, value in serializer.validated_data.items():
            setattr(item, key, value)
        item.updated_by = request.user
        item.full_clean()
        item.save()
        return Response(privacy_snapshot(), headers={'Cache-Control': 'private, no-store'})
