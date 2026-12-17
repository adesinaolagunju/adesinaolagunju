"""Theme API (phase R1): public tokens, and the Studio read / preview / save."""
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import theme as engine
from .auth_views import ProtectedView
from .content_views import Conflict
from .models import ContentAudit, SiteProfile, SiteTheme, SiteThemeVersion

VALUE_FIELDS = ('preset', *engine.BASE_KEYS, 'heading_font', 'body_font', 'reading_font', 'dark_overrides',
                'allow_dark_mode')
KEEP_VERSIONS = 20


def theme_values(theme):
    """The stored values, or the Original preset when the profile has no theme row yet."""
    if theme is None:
        return engine.default_values()
    return {field: getattr(theme, field) for field in VALUE_FIELDS}


def public_payload(values):
    built = engine.build(values)
    return {
        'preset': values['preset'],
        'fonts': {'heading': values['heading_font'], 'body': values['body_font'], 'reading': values['reading_font']},
        'allow_dark_mode': values['allow_dark_mode'],
        'light': built['light'],
        'dark': built['dark'],
    }


class TokensSerializer(serializers.Serializer):
    def get_fields(self):
        return {key: serializers.RegexField(engine.HEX.pattern) for key in engine.TOKEN_KEYS}


class PublicThemeSerializer(serializers.Serializer):
    preset = serializers.CharField()
    fonts = serializers.DictField(child=serializers.ChoiceField(choices=list(engine.FONTS)))
    allow_dark_mode = serializers.BooleanField()
    light = TokensSerializer()
    dark = TokensSerializer()


class PublicThemeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PublicThemeSerializer)
    def get(self, request, slug):
        profile = generics.get_object_or_404(SiteProfile.public, slug=slug)
        theme = SiteTheme.objects.filter(profile=profile).first()
        response = Response(public_payload(theme_values(theme)))
        response['Cache-Control'] = 'no-store'
        return response


class ThemeValuesSerializer(serializers.Serializer):
    """Shape only; colours, fonts and contrast are checked by ``core.theme.validation_errors``."""
    preset = serializers.CharField(max_length=20)
    primary = serializers.CharField(max_length=7)
    accent = serializers.CharField(max_length=7)
    highlight = serializers.CharField(max_length=7)
    background = serializers.CharField(max_length=7)
    surface = serializers.CharField(max_length=7)
    text = serializers.CharField(max_length=7)
    heading_font = serializers.CharField(max_length=20)
    body_font = serializers.CharField(max_length=20)
    reading_font = serializers.CharField(max_length=20)
    dark_overrides = serializers.DictField(child=serializers.CharField(max_length=7), required=False, default=dict)
    allow_dark_mode = serializers.BooleanField(required=False, default=True)

    def validate(self, attrs):
        values = engine.normalise(attrs)
        errors = engine.validation_errors(values)
        if errors:
            raise ValidationError(errors)
        return values


class ThemeSaveSerializer(ThemeValuesSerializer):
    profile = serializers.PrimaryKeyRelatedField(queryset=SiteProfile.objects.all())
    # 0 when the profile has no saved theme yet.
    expected_revision = serializers.IntegerField(min_value=0)


def studio_payload(profile, theme):
    values = theme_values(theme)
    built = engine.build(values)
    versions = list(theme.versions.all()[:10]) if theme else []
    return {
        'profile': profile.pk,
        'revision': theme.revision if theme else 0,
        'values': values,
        'tokens': {'light': built['light'], 'dark': built['dark']},
        'report': built['report'],
        'adjusted': built['adjusted'],
        'presets': [{'key': key, 'name': preset['name'], 'description': preset['description'],
                     'values': {**preset['base'], **preset['fonts'], 'preset': key}}
                    for key, preset in engine.PRESETS.items()],
        'fonts': [{'key': key, 'name': name} for key, name in engine.FONTS.items()],
        'dark_override_keys': list(engine.DARK_OVERRIDE_KEYS),
        'versions': [{'id': version.id, 'revision': version.revision, 'created_at': version.created_at,
                      'values': version.snapshot} for version in versions],
        'updated_at': theme.updated_at if theme else None,
    }


@extend_schema(exclude=True)
class ThemeAdminView(ProtectedView):
    audit_action = 'theme.saved'

    def get(self, request):
        profile_id = request.query_params.get('profile', '')
        if not profile_id.isdigit() or len(profile_id) > 10:
            raise ValidationError('A valid profile is required.')
        profile = generics.get_object_or_404(SiteProfile, pk=profile_id)
        theme = SiteTheme.objects.filter(profile=profile).first()
        return Response(studio_payload(profile, theme), headers={'Cache-Control': 'private, no-store'})

    @transaction.atomic
    def post(self, request):
        serializer = ThemeSaveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        profile = SiteProfile.objects.select_for_update().get(pk=values.pop('profile').pk)
        expected = values.pop('expected_revision')
        theme = SiteTheme.objects.select_for_update().filter(profile=profile).first()
        if (theme.revision if theme else 0) != expected:
            raise Conflict
        if theme is None:
            theme = SiteTheme(profile=profile, revision=0)
        for field in VALUE_FIELDS:
            setattr(theme, field, values[field])
        theme.revision += 1
        theme.updated_by = request.user
        theme.save()
        SiteThemeVersion.objects.create(theme=theme, revision=theme.revision, snapshot=theme_values(theme),
                                        actor=request.user)
        stale = list(theme.versions.values_list('id', flat=True)[KEEP_VERSIONS:])
        if stale:
            SiteThemeVersion.objects.filter(id__in=stale).delete()
        ContentAudit.objects.create(actor=request.user, profile=profile, event='updated', revision=theme.revision,
                                    entity_type='sitetheme', entity_id=theme.pk)
        self.audit_object_type, self.audit_object_id = 'sitetheme', str(theme.pk)
        return Response(studio_payload(profile, theme), headers={'Cache-Control': 'private, no-store'})


@extend_schema(exclude=True)
class ThemePreviewView(ProtectedView):
    """Tokens and the contrast report for unsaved values. Nothing is stored and the public site is not touched."""
    audit_action = 'theme.preview'

    def post(self, request):
        # Contrast failures are returned (not raised), so the Studio can show which pair fails while editing.
        if not isinstance(request.data, dict):
            raise ValidationError('Send the theme values as an object.')
        data = {key: request.data.get(key) for key in VALUE_FIELDS}
        data['dark_overrides'] = data.get('dark_overrides') or {}
        data['allow_dark_mode'] = bool(data.get('allow_dark_mode', True))
        values = engine.normalise(data)
        errors = engine.validation_errors(values)
        shape_only = {key: value for key, value in errors.items() if key != 'contrast'}
        if shape_only:
            raise ValidationError(shape_only)
        built = engine.build(values)
        return Response({'tokens': {'light': built['light'], 'dark': built['dark']}, 'report': built['report'],
                         'adjusted': built['adjusted'], 'errors': errors.get('contrast', [])},
                        headers={'Cache-Control': 'private, no-store'})
