"""Studio ▸ Site ▸ Site text and Pages; public simple pages (phase R6)."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import site_text as rules
from .auth_views import ProtectedView
from .content_views import Conflict
from .models import ContentAudit, SitePage, SiteProfile, SiteText
from .rich_text import empty_document, render_tiptap

PAGE_DEFAULTS = {
    'now': {'title': 'Now', 'intro': 'What I am focused on at the moment.'},
    'uses': {'title': 'Uses', 'intro': 'The tools, hardware and software I use every day.'},
    'press': {'title': 'Press kit', 'intro': 'Short and long biographies, photos and facts for journalists and event organisers.'},
}


def _profile_from_query(request):
    profile_id = request.query_params.get('profile', '')
    if not profile_id.isdigit() or len(profile_id) > 10:
        raise ValidationError('A valid profile is required.')
    return generics.get_object_or_404(SiteProfile, pk=profile_id)


def _profile_for_write(data):
    profile_id, expected = data.get('profile'), data.get('expected_revision')
    if not isinstance(profile_id, int) or not isinstance(expected, int) or isinstance(expected, bool) or expected < 0:
        raise ValidationError({'profile': ['A valid profile and expected_revision are required.']})
    return generics.get_object_or_404(SiteProfile.objects.select_for_update(), pk=profile_id), expected


# --- Site text ------------------------------------------------------------------------------------------------------

def text_payload(profile, row):
    return {'profile': profile.pk, 'revision': row.revision if row else 0,
            'values': rules.public_overrides(row.values if row else {}), 'keys': rules.registry(), 'groups': list(rules.GROUPS)}


@extend_schema(exclude=True)
class SiteTextAdminView(ProtectedView):
    audit_action = 'site-text.saved'

    def get(self, request):
        profile = _profile_from_query(request)
        return Response(text_payload(profile, SiteText.objects.filter(profile=profile).first()),
                        headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        profile, expected = _profile_for_write(data)
        values = data.get('values')
        problems = rules.errors(values)
        if problems:
            raise ValidationError(problems)
        row = SiteText.objects.select_for_update().filter(profile=profile).first()
        if (row.revision if row else 0) != expected:
            raise Conflict
        if row is None:
            row = SiteText(profile=profile, revision=0)
        row.values = rules.clean(values)
        row.revision += 1
        row.updated_by = request.user
        row.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='updated', revision=row.revision,
                                    entity_type='sitetext', entity_id=row.pk)
        self.audit_object_type, self.audit_object_id = 'sitetext', str(row.pk)
        return Response(text_payload(profile, row), headers={'Cache-Control': 'private, no-store'})


# --- Pages -----------------------------------------------------------------------------------------------------------

def page_values(page, kind):
    if page is None:
        return {'kind': kind, 'enabled': False, 'title': PAGE_DEFAULTS[kind]['title'], 'intro': PAGE_DEFAULTS[kind]['intro'],
                'body': empty_document(), 'meta_description': '', 'revision': 0, 'updated_at': None}
    return {'kind': kind, 'enabled': page.enabled, 'title': page.title, 'intro': page.intro, 'body': page.body,
            'meta_description': page.meta_description, 'revision': page.revision, 'updated_at': page.updated_at}


def pages_payload(profile):
    existing = {page.kind: page for page in SitePage.objects.filter(profile=profile)}
    return {'profile': profile.pk, 'pages': [page_values(existing.get(kind), kind) for kind in PAGE_DEFAULTS],
            'paths': {kind: f'/{kind}' for kind in PAGE_DEFAULTS}}


class PageWriteSerializer(serializers.Serializer):
    profile = serializers.IntegerField(min_value=1)
    kind = serializers.ChoiceField(choices=SitePage.Kind.choices)
    expected_revision = serializers.IntegerField(min_value=0)
    enabled = serializers.BooleanField()
    title = serializers.CharField(max_length=120)
    intro = serializers.CharField(max_length=300, allow_blank=True)
    body = serializers.JSONField()
    meta_description = serializers.CharField(max_length=300, allow_blank=True)


@extend_schema(exclude=True)
class SitePagesAdminView(ProtectedView):
    audit_action = 'site-page.saved'

    def get(self, request):
        return Response(pages_payload(_profile_from_query(request)), headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        serializer = PageWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        profile = generics.get_object_or_404(SiteProfile.objects.select_for_update(), pk=values['profile'])
        try:
            rendered = render_tiptap(values['body'])
        except DjangoValidationError as exc:
            raise ValidationError({'body': exc.messages or ['The page text is not valid.']}) from None
        page = SitePage.objects.select_for_update().filter(profile=profile, kind=values['kind']).first()
        if (page.revision if page else 0) != values['expected_revision']:
            raise Conflict
        if page is None:
            page = SitePage(profile=profile, kind=values['kind'], revision=0)
        page.enabled = values['enabled']
        page.title = values['title'].strip()
        page.intro = values['intro'].strip()
        page.body = rendered['body']
        page.safe_html = rendered['safe_html']
        page.plain_text = rendered['plain_text']
        page.meta_description = values['meta_description'].strip()
        page.revision += 1
        page.updated_by = request.user
        page.save()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='updated', revision=page.revision,
                                    entity_type='sitepage', entity_id=page.pk)
        self.audit_object_type, self.audit_object_id = 'sitepage', str(page.pk)
        return Response(pages_payload(profile), headers={'Cache-Control': 'private, no-store'})


class PublicSitePageSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=SitePage.Kind.choices)
    title = serializers.CharField()
    intro = serializers.CharField(allow_blank=True)
    safe_html = serializers.CharField(allow_blank=True)
    meta_description = serializers.CharField(allow_blank=True)
    updated_at = serializers.DateTimeField()


class PublicSitePageView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicSitePageSerializer)
    def get(self, request, slug, kind):
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        page = generics.get_object_or_404(SitePage, profile=profile, kind=kind, enabled=True)
        description = page.meta_description or ' '.join(page.plain_text.split())[:160]
        data = {'kind': page.kind, 'title': page.title, 'intro': page.intro, 'safe_html': page.safe_html,
                'meta_description': description, 'updated_at': page.updated_at}
        return Response(PublicSitePageSerializer(data).data, headers={'Cache-Control': 'no-store'})
